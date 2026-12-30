# Offline translator

MeshChatX uses the Bergamot Translator WebAssembly runtime for local translation. Message text stays on this device. MeshChatX does not upload text to a cloud translation service, and releases do not bundle language packs.

![Translator with an installed pack and language selectors](../assets/guides/translator/01-translator-overview-dark.webp)

## How it works

- The Bergamot WASM engine ships with MeshChatX, so it is available offline.
- Language packs are separate archives you download or import yourself.
- Imported packs live under the MeshChatX storage directory in `translation-packs/`. They are served same-origin to the translation worker.
- Conversations, Relay Chat, and the standalone translator use the same engine and installed pack set.
- A translation is stored on this device. Reopening the conversation shows it without running the model again. Editing the original message invalidates that stored translation.

## Download packs with confirmation

Open the **Translator** tool and choose **Download packs**. Before the catalog opens, MeshChatX shows an **Internet connection required** prompt. The prompt names the model server host, normally `s3.quad4.io` or the host from your custom `translation_models_url` setting.

![Internet confirmation before the translation catalog opens](../assets/guides/translator/02-catalog-confirm-dark.webp)

Choose **Confirm** to open the catalog. Choose **Cancel** to keep the catalog closed. Cancel makes no catalog request.

The same confirmation appears before downloading one language pack and before **Download all**. The action in the prompt says which operation is about to run. A loopback or LAN model server skips the prompt. This makes a local mirror practical for offline networks.

In **Settings**, under **Translation**, the **Model server** field sets `translation_models_url`. A blank value uses the MeshChatX archive at `https://s3.quad4.io/firefox-models`. Downloads are checked against their published checksums before install. When the archive copy is newer than an installed pack, the row offers **Update**.

Privacy Mode blocks these outbound downloads at the backend even after a confirmation. Translation with packs you already installed still works because it makes no network request.

## Import packs offline

Use **Import pack** when you already have an archive. No internet prompt appears because the file stays local.

A pack archive can be a `.zip` or `.tar` file with one of these layouts:

- A top-level `pack.json` plus a directory named with the pair code.
- A top-level `registry.json` describing multiple pair directories.
- A single directory named with the pair code, with files named like `model.<pair>.npz`, `lex.<pair>.s2t.bin`, and `vocab.<pair>.spm`.

The pair code has four letters. For example, `enes` means English to Spanish. A friend or organisation can share pack archives over the mesh. You can also copy them to removable media and import them without any network connection.

## Use the standalone translator

1. Open the **Translator** tool.
2. Pick the source and target languages.
3. Paste or type the text.
4. Choose **Translate**.

The output appears locally in the Translation box. Use **Copy** to copy it or **Clear** to empty the draft.

## Translate messages

Translation in conversations is opt-in:

1. Open the message menu with right-click or long-press.
2. Choose **Translate message**.
3. Pick a target pair.
4. Read the translation inline. Choose **Show original** to switch back.

The last target pair is remembered. If no installed pack covers the pair, the UI explains that and links to the pack library.

Relay Chat uses the same message action. The room composer can translate a draft before sending. **Auto-translate this conversation** translates new messages in that room when a pack exists.

## Remove packs

Open the pack library and choose **Remove** on the pack row. Removing a pack deletes its local model files. Existing translations stored in conversations remain visible, but new translations for that pair stop working until you install the pack again.

## Troubleshooting

- **The catalog does not open.** You may have cancelled the confirmation prompt. Privacy Mode can also block the backend request.
- **A custom mirror does not prompt.** Check the host first. Loopback, `.local`, and private LAN addresses skip the prompt by design.
- **Import fails.** Check that the archive contains `model`, `lex`, and `vocab` files for a four-letter pair code.
- **Translation is slow.** Large models use memory and CPU. Older phones and low-memory tablets can take several seconds for the first translation in a session.
- **A pair is missing.** Install the reverse direction as well when you need two-way translation. Some archives ship directions as separate pairs.

## Privacy

Pack files and the Bergamot worker are loaded from the same origin. Text does not leave the device for translation. The only clearnet requests in this feature are catalog and pack downloads, and MeshChatX asks before starting them when the server is remote.
