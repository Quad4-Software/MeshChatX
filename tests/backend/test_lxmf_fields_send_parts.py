# SPDX-License-Identifier: 0BSD

"""Send-parts validation errors must name the missing or malformed piece."""

import base64

import pytest

from meshchatx.src.backend.http.routes.lxmf import _lxmf_fields_to_send_parts

_PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
_PNG_B64 = base64.b64encode(_PNG).decode("ascii")


def test_image_without_bytes_error_names_the_missing_key():
    with pytest.raises(ValueError, match=r"image\.image_bytes"):
        _lxmf_fields_to_send_parts({"image": {"image_type": "png"}})


def test_image_without_bytes_keeps_message_prefix():
    with pytest.raises(ValueError, match=r"^Invalid lxmf_message\.fields"):
        _lxmf_fields_to_send_parts({"image": {"image_type": "png"}})


def test_image_malformed_base64_error_names_base64():
    with pytest.raises(ValueError, match=r"image\.image_bytes"):
        _lxmf_fields_to_send_parts(
            {"image": {"image_type": "png", "image_bytes": "!!!not-base64!!!"}}
        )


def test_audio_without_bytes_error_names_the_missing_key():
    with pytest.raises(ValueError, match=r"audio\.audio_bytes"):
        _lxmf_fields_to_send_parts({"audio": {"audio_mode": 1}})


def test_file_attachment_without_bytes_error_names_the_missing_key():
    with pytest.raises(ValueError, match=r"file_bytes"):
        _lxmf_fields_to_send_parts({"file_attachments": [{"file_name": "a.txt"}]})


def test_valid_image_still_builds():
    image_field, audio_field, files_field, _telemetry, _commands = (
        _lxmf_fields_to_send_parts(
            {"image": {"image_type": "png", "image_bytes": _PNG_B64}}
        )
    )
    assert image_field is not None
    assert audio_field is None
    assert files_field is None
