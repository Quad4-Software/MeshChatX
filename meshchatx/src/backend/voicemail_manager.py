# SPDX-License-Identifier: 0BSD

import contextlib
import os
import platform
import shutil
import subprocess
import sys
import threading
import time

import RNS

from . import audio_codec


def __getattr__(name: str):
    # LXST pulls in numpy and audio backends, so its symbols resolve
    # lazily through module __getattr__ instead of top-level imports.
    # Keeping the names module-scoped keeps tests patching them working.
    if name == "LXST":
        import LXST

        return LXST
    if name == "Null":
        from LXST.Codecs import Null

        return Null
    if name == "Pipeline":
        from LXST.Pipeline import Pipeline

        return Pipeline
    if name == "OpusFileSink":
        from LXST.Sinks import OpusFileSink

        return OpusFileSink
    if name == "OpusFileSource":
        from LXST.Sources import OpusFileSource

        return OpusFileSource
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def _lxst_symbols():
    # Bare names would miss module __getattr__ on a global load, so resolve
    # through the module object, which also picks up test patches.
    mod = sys.modules[__name__]
    return mod.LXST, mod.Null, mod.Pipeline, mod.OpusFileSink, mod.OpusFileSource


class VoicemailManager:
    def __init__(self, db, config, telephone_manager, storage_dir):
        self.db = db
        self.config = config
        self.telephone_manager = telephone_manager
        self.storage_dir = os.path.join(storage_dir, "voicemails")
        self.greetings_dir = os.path.join(self.storage_dir, "greetings")
        self.recordings_dir = os.path.join(self.storage_dir, "recordings")

        # Ensure directories exist
        os.makedirs(self.greetings_dir, exist_ok=True)
        os.makedirs(self.recordings_dir, exist_ok=True)

        self.is_recording = False
        self.is_greeting_recording = False
        self.recording_pipeline = None
        self.recording_sink = None
        self.recording_start_time = None
        self.recording_remote_identity = None
        self.recording_filename = None

        self.on_new_voicemail_callback = None

        # stabilization delay for voicemail greeting
        self.STABILIZATION_DELAY = 1.0

        self.espeak_path = self._find_espeak()
        self.has_espeak = self.espeak_path is not None

        if self.has_espeak:
            RNS.log(f"Voicemail: Found eSpeak at {self.espeak_path}", RNS.LOG_DEBUG)
        else:
            RNS.log("Voicemail: eSpeak not found", RNS.LOG_ERROR)

    def get_name_for_identity_hash(self, identity_hash):
        """Default implementation, should be patched by ReticulumMeshChat."""
        return

    def _find_bundled_binary(self, name):
        if getattr(sys, "frozen", False):
            exe_dir = os.path.dirname(sys.executable)
            # Try in bin/ subdirectory of the executable
            local_bin = os.path.join(exe_dir, "bin", name)
            if platform.system() == "Windows":
                local_bin += ".exe"
            if os.path.exists(local_bin):
                return local_bin
            # Try in executable directory itself
            local_bin = os.path.join(exe_dir, name)
            if platform.system() == "Windows":
                local_bin += ".exe"
            if os.path.exists(local_bin):
                return local_bin
        return None

    def _find_espeak(self):
        # Try bundled first
        bundled = self._find_bundled_binary("espeak-ng")
        if bundled:
            return bundled
        bundled = self._find_bundled_binary("espeak")
        if bundled:
            return bundled

        # Try standard name first
        path = shutil.which("espeak-ng")
        if path:
            return path

        # Try without -ng suffix
        path = shutil.which("espeak")
        if path:
            return path

        # Windows common install locations if not in PATH
        if platform.system() == "Windows":
            common_paths = [
                os.path.expandvars(r"%ProgramFiles%\eSpeak NG\espeak-ng.exe"),
                os.path.expandvars(r"%ProgramFiles(x86)%\eSpeak NG\espeak-ng.exe"),
                os.path.expandvars(r"%ProgramFiles%\eSpeak\espeak.exe"),
            ]
            for p in common_paths:
                if os.path.exists(p):
                    return p

        return None

    def generate_greeting(self, text):
        if not self.has_espeak:
            msg = "espeak-ng is required for greeting generation"
            raise RuntimeError(msg)

        wav_path = os.path.join(self.greetings_dir, "greeting.wav")

        try:
            speed = str(self.config.voicemail_tts_speed.get())
            pitch = str(self.config.voicemail_tts_pitch.get())
            voice = self.config.voicemail_tts_voice.get()
            gap = str(self.config.voicemail_tts_word_gap.get())

            cmd = [
                self.espeak_path,
                "-s",
                speed,
                "-p",
                pitch,
                "-g",
                gap,
                "-k",
                "10",
                "-v",
                voice,
                "-w",
                wav_path,
            ]

            RNS.log(
                f"Voicemail: Generating greeting with command: {' '.join(cmd)}",
                RNS.LOG_DEBUG,
            )
            # Text goes over stdin: a greeting starting with '-' would
            # otherwise be parsed as an espeak flag.
            subprocess.run(cmd, input=text.encode("utf-8"), check=True, timeout=30)

            return self.convert_to_greeting(wav_path)
        finally:
            if os.path.exists(wav_path):
                os.remove(wav_path)

    def convert_to_greeting(self, input_path):
        """Decode input_path and write the OGG/Opus voicemail greeting.

        Any miniaudio-supported format is accepted. Output uses LXST's voice profile.
        """
        opus_path = os.path.join(self.greetings_dir, "greeting.opus")
        audio_codec.encode_audio_to_ogg_opus(input_path, opus_path)
        return opus_path

    def remove_greeting(self):
        opus_path = os.path.join(self.greetings_dir, "greeting.opus")
        if os.path.exists(opus_path):
            os.remove(opus_path)
        return True

    def handle_incoming_call(self, caller_identity):
        RNS.log(
            f"Voicemail: handle_incoming_call from {RNS.prettyhexrep(caller_identity.hash)}",
            RNS.LOG_DEBUG,
        )
        if not self.config.voicemail_enabled.get():
            RNS.log("Voicemail: Voicemail is disabled", RNS.LOG_DEBUG)
            return

        caller_hash = caller_identity.hash.hex()
        is_blocked = False
        if self.db:
            try:
                if self.db.misc.is_destination_blocked(caller_hash):
                    is_blocked = True
                else:
                    for ann in self.db.announces.get_announces_by_identity_hash(
                        caller_hash,
                    ):
                        dest = ann.get("destination_hash")
                        if dest and self.db.misc.is_destination_blocked(dest):
                            is_blocked = True
                            break
            except Exception:
                # Fail closed: a lookup error must not auto-answer a caller the
                # blocklist was supposed to refuse.
                is_blocked = True
        if is_blocked:
            RNS.log(
                f"Voicemail: Caller {RNS.prettyhexrep(caller_identity.hash)} is blocked; skipping auto-answer",
                RNS.LOG_DEBUG,
            )
            return

        delay = self.config.voicemail_auto_answer_delay_seconds.get()
        RNS.log(f"Voicemail: Will auto-answer in {delay} seconds", RNS.LOG_DEBUG)

        # Bind the timer to this link object: a hangup+redial by the same
        # caller must not auto-answer the replacement call.
        telephone = self.telephone_manager.telephone
        scheduled_call = telephone.active_call if telephone else None

        def voicemail_job():
            RNS.log(
                f"Voicemail: Auto-answer timer started for {RNS.prettyhexrep(caller_identity.hash)}",
                RNS.LOG_DEBUG,
            )
            time.sleep(delay)

            # Check if still ringing and no other active call
            telephone = self.telephone_manager.telephone
            if not telephone:
                RNS.log("Voicemail: No telephone object", RNS.LOG_ERROR)
                return
            if (
                scheduled_call is not None
                and telephone.active_call is not scheduled_call
            ):
                RNS.log(
                    "Voicemail: Call instance changed since scheduling, skipping auto-answer",
                    RNS.LOG_DEBUG,
                )
                return

            RNS.log(
                f"Voicemail: Checking status. Call status: {telephone.call_status}, Active call: {telephone.active_call}",
                RNS.LOG_DEBUG,
            )

            active_call_remote_identity = (
                telephone.active_call.get_remote_identity()
                if (telephone and telephone.active_call)
                else None
            )
            if (
                telephone
                and telephone.active_call
                and active_call_remote_identity
                and active_call_remote_identity.hash == caller_identity.hash
                and telephone.call_status == 4  # Ringing
            ):
                RNS.log(
                    f"Auto-answering call from {RNS.prettyhexrep(caller_identity.hash)} for voicemail",
                    RNS.LOG_INFO,
                )
                self.start_voicemail_session(caller_identity)
            else:
                RNS.log(
                    "Voicemail: Auto-answer conditions not met after delay",
                    RNS.LOG_DEBUG,
                )
                if telephone.active_call:
                    remote_identity = telephone.active_call.get_remote_identity()
                    if remote_identity:
                        RNS.log(
                            f"Voicemail: Active call remote: {RNS.prettyhexrep(remote_identity.hash)}",
                            RNS.LOG_DEBUG,
                        )
                    else:
                        RNS.log(
                            "Voicemail: Active call remote identity not found",
                            RNS.LOG_DEBUG,
                        )

        threading.Thread(
            target=voicemail_job, daemon=True, name="mcx-voicemail"
        ).start()

    def start_voicemail_session(self, caller_identity):
        telephone = self.telephone_manager.telephone
        if not telephone:
            return

        # Answer the call if it's still ringing
        if telephone.call_status == 4:  # STATUS_RINGING
            if not telephone.answer(caller_identity):
                RNS.log("Voicemail: Failed to answer call", RNS.LOG_ERROR)
                return
        elif telephone.call_status != 6:  # STATUS_ESTABLISHED
            RNS.log(
                f"Voicemail: Cannot start session, call status is {telephone.call_status}",
                RNS.LOG_DEBUG,
            )
            return

        # Mark voicemail session active
        self.telephone_manager.is_voicemail_session_active = True

        # Stop microphone if it's active
        if telephone.audio_input:
            with contextlib.suppress(Exception):
                telephone.audio_input.stop()

        greeting_path = os.path.join(self.greetings_dir, "greeting.opus")
        if not os.path.exists(greeting_path):
            if self.has_espeak:
                try:
                    self.generate_greeting(self.config.voicemail_greeting.get())
                except Exception as e:
                    RNS.log(
                        f"Voicemail: Could not generate initial greeting: {e}",
                        RNS.LOG_ERROR,
                    )
            else:
                RNS.log(
                    "Voicemail: espeak-ng missing, cannot generate greeting",
                    RNS.LOG_WARNING,
                )

        def session_job():
            LXST, Null, Pipeline, _opus_sink, OpusFileSource = _lxst_symbols()
            prev_receive_muted = self.telephone_manager.receive_muted
            with contextlib.suppress(Exception):
                # Prevent remote audio from playing locally
                self.telephone_manager.mute_receive()

            try:
                # Wait for link to stabilize
                RNS.log(
                    f"Voicemail: Waiting {self.STABILIZATION_DELAY}s for link stabilization...",
                    RNS.LOG_DEBUG,
                )
                time.sleep(self.STABILIZATION_DELAY)

                if not telephone.active_call:
                    RNS.log(
                        "Voicemail: Call ended during stabilization delay",
                        RNS.LOG_DEBUG,
                    )
                    return

                # 1. Play greeting
                if os.path.exists(greeting_path):
                    try:
                        greeting_source = OpusFileSource(
                            greeting_path,
                            target_frame_ms=60,
                            timed=True,
                        )
                        # Attach to transmit mixer
                        greeting_pipeline = Pipeline(
                            source=greeting_source,
                            codec=Null(),
                            sink=telephone.transmit_mixer,
                        )
                        greeting_pipeline.start()

                        # Wait for greeting to finish
                        while greeting_source.running:
                            time.sleep(0.1)
                            if not telephone.active_call:
                                greeting_pipeline.stop()
                                return

                        greeting_pipeline.stop()
                    except Exception as e:
                        RNS.log(
                            f"Voicemail: Could not play greeting (libs missing?): {e}",
                            RNS.LOG_ERROR,
                        )
                else:
                    RNS.log("Voicemail: No greeting available to play", RNS.LOG_WARNING)

                if not telephone.active_call:
                    return

                # 2. Play beep
                beep_source = LXST.ToneSource(
                    frequency=800,
                    gain=0.1,
                    target_frame_ms=60,
                    codec=Null(),
                    sink=telephone.transmit_mixer,
                )
                beep_source.start()
                time.sleep(0.5)
                beep_source.stop()

                if not telephone.active_call:
                    return

                # 3. Start recording
                self.start_recording(caller_identity)

                # 4. Wait for max recording time or hangup
                max_time = self.config.voicemail_max_recording_seconds.get()
                start_wait = time.time()
                while self.is_recording and (time.time() - start_wait < max_time):
                    time.sleep(0.5)
                    if not telephone.active_call:
                        break

                # 5. End session
                if telephone.active_call:
                    telephone.hangup()

                self.stop_recording()

            except Exception as e:
                RNS.log(f"Error during voicemail session: {e}", RNS.LOG_ERROR)
                if self.is_recording:
                    self.stop_recording()
            finally:
                self.telephone_manager.is_voicemail_session_active = False
                with contextlib.suppress(Exception):
                    if not prev_receive_muted:
                        self.telephone_manager.unmute_receive()

        threading.Thread(target=session_job, daemon=True, name="mcx-voicemail").start()

    def start_recording(self, caller_identity):
        telephone = self.telephone_manager.telephone
        if not telephone or not telephone.active_call:
            return

        timestamp = time.time()
        filename = f"voicemail_{caller_identity.hash.hex()}_{int(timestamp)}.opus"
        filepath = os.path.join(self.recordings_dir, filename)

        try:
            _lxst, Null, Pipeline, OpusFileSink, _opus_source = _lxst_symbols()

            self.recording_sink = OpusFileSink(filepath)
            self.recording_sink.samplerate = 48000

            self.recording_pipeline = Pipeline(
                telephone.active_call.audio_source,
                Null(),
                self.recording_sink,
            )
            self.recording_pipeline.start()

            self.is_recording = True
            self.recording_start_time = timestamp
            self.recording_remote_identity = caller_identity
            self.recording_filename = filename

            RNS.log(
                f"Started recording voicemail from {RNS.prettyhexrep(caller_identity.hash)}",
                RNS.LOG_DEBUG,
            )
        except Exception as e:
            RNS.log(f"Failed to start recording: {e}", RNS.LOG_ERROR)
            # Restore the call's audio source if a half-built pipeline stole it.
            audio_source = getattr(
                getattr(telephone, "active_call", None),
                "audio_source",
                None,
            )
            if (
                audio_source is not None
                and self.recording_sink is not None
                and getattr(audio_source, "sink", None) is self.recording_sink
            ):
                with contextlib.suppress(Exception):
                    audio_source.sink = getattr(telephone, "receive_mixer", None)
                    audio_source.pipeline = None
            self._stop_sink_bounded(getattr(self, "recording_sink", None))
            self.recording_sink = None
            self.recording_pipeline = None
            self.is_recording = False

    @staticmethod
    def _stop_sink_bounded(sink, timeout_s: float = 5.0) -> None:
        """Stop an OpusFileSink without blocking forever on a dead digest thread."""
        if sink is None:
            return
        done = threading.Event()

        def _stop():
            try:
                sink.stop()
            except Exception:
                pass
            finally:
                done.set()

        threading.Thread(target=_stop, daemon=True, name="mcx-voicemail").start()
        done.wait(timeout_s)

    def stop_recording(self):
        if not self.is_recording:
            return

        try:
            if self.recording_start_time is None:
                duration = 0
            else:
                duration = int(time.time() - self.recording_start_time)

            if self.recording_pipeline:
                self.recording_pipeline.stop()

            if self.recording_sink:
                self._stop_sink_bounded(self.recording_sink)

            # Pipeline.__init__ repointed audio_source.sink at the recording
            # sink. Restore the receive mixer so remote audio is not dropped
            # if the call outlives the recording.
            telephone = self.telephone_manager.telephone
            audio_source = getattr(
                getattr(telephone, "active_call", None),
                "audio_source",
                None,
            )
            if (
                audio_source is not None
                and self.recording_sink is not None
                and audio_source.sink is self.recording_sink
            ):
                audio_source.sink = getattr(telephone, "receive_mixer", None)
                audio_source.pipeline = None

            self.recording_sink = None
            self.recording_pipeline = None

            # Save to database if long enough
            if duration >= 1 and self.recording_filename:
                filepath = os.path.join(self.recordings_dir, self.recording_filename)
                self._fix_recording(filepath)

                # If recording is missing or empty (no frames), synthesize a small silence file
                if (not os.path.exists(filepath)) or os.path.getsize(filepath) == 0:
                    self._write_silence_file(filepath, max(duration, 1))

                remote_name = self.get_name_for_identity_hash(
                    self.recording_remote_identity.hash.hex(),
                )
                if os.path.exists(filepath) and os.path.getsize(filepath) > 0:
                    self.db.voicemails.add_voicemail(
                        remote_identity_hash=self.recording_remote_identity.hash.hex(),
                        remote_identity_name=remote_name,
                        filename=self.recording_filename,
                        duration_seconds=duration,
                        timestamp=self.recording_start_time,
                    )
                    RNS.log(
                        f"Saved voicemail from {RNS.prettyhexrep(self.recording_remote_identity.hash)} ({duration}s)",
                        RNS.LOG_DEBUG,
                    )
                else:
                    RNS.log(
                        f"Voicemail: Recording missing for {self.recording_filename}, skipping DB insert",
                        RNS.LOG_ERROR,
                    )

                if self.on_new_voicemail_callback:
                    self.on_new_voicemail_callback(
                        self.recording_remote_identity.hash.hex(),
                        remote_name,
                        duration,
                    )
            # Delete short/empty recording
            elif self.recording_filename:
                filepath = os.path.join(
                    self.recordings_dir,
                    self.recording_filename,
                )
                if os.path.exists(filepath):
                    os.remove(filepath)

            self.is_recording = False
            self.is_greeting_recording = False
            self.recording_start_time = None
            self.recording_remote_identity = None
            self.recording_filename = None

        except Exception as e:
            RNS.log(f"Error stopping recording: {e}", RNS.LOG_ERROR)
            self.is_recording = False
        finally:
            self.telephone_manager.is_voicemail_session_active = False

    def _fix_recording(self, filepath):
        """Ensure filepath is a valid OGG/Opus file.

        OpusFileSink already produces valid OGG containers, so the common
        case is a no-op (the file already starts with OggS). For any
        other input, we try to decode and re-encode using audio_codec
        which covers WAV/MP3/FLAC/Vorbis/Opus.
        """
        if not os.path.exists(filepath):
            return

        try:
            with open(filepath, "rb") as f:
                head = f.read(4)
            if head == b"OggS":
                return

            with open(filepath, "rb") as f:
                payload = f.read()
            encoded = audio_codec.encode_audio_bytes_to_ogg_opus(payload)
            if encoded is None or not encoded.startswith(b"OggS"):
                RNS.log(
                    f"Voicemail: Could not normalise recording {filepath}",
                    RNS.LOG_WARNING,
                )
                return
            with open(filepath, "wb") as f:
                f.write(encoded)
            RNS.log(
                f"Voicemail: Fixed recording format for {filepath}",
                RNS.LOG_DEBUG,
            )
        except Exception as e:
            RNS.log(f"Voicemail: Error fixing recording {filepath}: {e}", RNS.LOG_ERROR)

    def _write_silence_file(self, filepath, seconds=1):
        """Write a minimal OGG/Opus silence file at filepath."""
        try:
            audio_codec.write_silence_ogg_opus(filepath, seconds=max(1, seconds))
            return os.path.exists(filepath) and os.path.getsize(filepath) > 0
        except Exception as e:
            RNS.log(
                f"Voicemail: Error creating silence file for {filepath}: {e}",
                RNS.LOG_ERROR,
            )
            return False

    def start_greeting_recording(self):
        telephone = self.telephone_manager.telephone
        if not telephone:
            return

        # Ensure we have audio input
        if not telephone.audio_input:
            RNS.log(
                "Voicemail: No audio input available for recording greeting",
                RNS.LOG_ERROR,
            )
            return

        temp_wav = os.path.join(self.greetings_dir, "temp_greeting.wav")
        if os.path.exists(temp_wav):
            os.remove(temp_wav)

        try:
            _lxst, Null, Pipeline, OpusFileSink, _opus_source = _lxst_symbols()

            # Write to a temp path first so a failed recording cannot clobber
            # a previously valid greeting.opus.
            greeting_tmp = os.path.join(self.greetings_dir, "greeting.opus.tmp")
            self._greeting_tmp_path = greeting_tmp
            self.greeting_recording_sink = OpusFileSink(greeting_tmp)
            self.greeting_recording_sink.samplerate = 48000

            self.greeting_recording_pipeline = Pipeline(
                telephone.audio_input,
                Null(),
                self.greeting_recording_sink,
            )
            self.greeting_recording_pipeline.start()

            self.is_greeting_recording = True
            RNS.log("Voicemail: Started recording greeting from mic", RNS.LOG_DEBUG)
        except Exception as e:
            RNS.log(
                f"Voicemail: Failed to start greeting recording: {e}",
                RNS.LOG_ERROR,
            )
            # Partial setup must not leave audio_input repointed at a dead
            # sink for the rest of the call.
            audio_input = getattr(telephone, "audio_input", None)
            if (
                audio_input is not None
                and self.greeting_recording_sink is not None
                and getattr(audio_input, "sink", None) is self.greeting_recording_sink
            ):
                with contextlib.suppress(Exception):
                    audio_input.sink = getattr(telephone, "transmit_mixer", None)
                    audio_input.pipeline = None
            self._stop_sink_bounded(getattr(self, "greeting_recording_sink", None))
            self.greeting_recording_sink = None
            self.greeting_recording_pipeline = None
            self.is_greeting_recording = False
            tmp = getattr(self, "_greeting_tmp_path", None)
            self._greeting_tmp_path = None
            if tmp:
                with contextlib.suppress(OSError):
                    os.remove(tmp)

    def stop_greeting_recording(self):
        if not self.is_greeting_recording:
            return

        try:
            if self.greeting_recording_pipeline:
                self.greeting_recording_pipeline.stop()

            if self.greeting_recording_sink:
                self._stop_sink_bounded(self.greeting_recording_sink)

            # The greeting pipeline repointed audio_input.sink at the
            # recording sink. Restore the transmit mixer or the mic stays
            # dead for the rest of the call.
            telephone = self.telephone_manager.telephone
            audio_input = getattr(telephone, "audio_input", None)
            if (
                audio_input is not None
                and self.greeting_recording_sink is not None
                and audio_input.sink is self.greeting_recording_sink
            ):
                audio_input.sink = getattr(telephone, "transmit_mixer", None)
                audio_input.pipeline = None

            self.greeting_recording_sink = None
            self.greeting_recording_pipeline = None
            self.is_greeting_recording = False
            tmp = getattr(self, "_greeting_tmp_path", None)
            self._greeting_tmp_path = None
            if tmp and os.path.isfile(tmp) and os.path.getsize(tmp) > 0:
                with contextlib.suppress(OSError):
                    os.replace(
                        tmp,
                        os.path.join(self.greetings_dir, "greeting.opus"),
                    )
            elif tmp:
                with contextlib.suppress(OSError):
                    os.remove(tmp)
            RNS.log("Voicemail: Stopped recording greeting from mic", RNS.LOG_DEBUG)
        except Exception as e:
            RNS.log(f"Voicemail: Error stopping greeting recording: {e}", RNS.LOG_ERROR)
            self.is_greeting_recording = False
