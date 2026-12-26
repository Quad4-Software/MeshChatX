# SPDX-License-Identifier: 0BSD

from contextlib import contextmanager

from .messages_created_at import (
    _LXMF_CANONICAL_CREATED_AT_FMT as _LXMF_CANONICAL_CREATED_AT_FMT,
)
from .messages_created_at import (
    _lxmf_canonical_created_at as _lxmf_canonical_created_at,
)
from .messages_created_at import (
    _lxmf_created_at_cutoff_iso as _lxmf_created_at_cutoff_iso,
)
from .messages_created_at import (
    _lxmf_created_at_epoch as _lxmf_created_at_epoch,
)
from .messages_delivery import MessageDeliveryMixin
from .messages_folders import MessageFoldersMixin
from .messages_forwarding import MessageForwardingMixin
from .messages_read import MessageReadMixin
from .messages_read_state import MessageReadStateMixin
from .messages_retention import MessageRetentionMixin
from .messages_schema import (
    _LXMF_ATTACHMENT_FLAG_KEYS as _LXMF_ATTACHMENT_FLAG_KEYS,
)
from .messages_schema import (
    _LXMF_EXPORT_ONLY_KEYS as _LXMF_EXPORT_ONLY_KEYS,
)
from .messages_schema import (
    _LXMF_KEEP_IF_INCOMING_BLANK as _LXMF_KEEP_IF_INCOMING_BLANK,
)
from .messages_schema import (
    _LXMF_OPTIONAL_UPSERT_FIELDS as _LXMF_OPTIONAL_UPSERT_FIELDS,
)
from .messages_schema import _LXMF_RETENTION_CHUNK as _LXMF_RETENTION_CHUNK
from .messages_schema import _LXMF_UPSERT_FIELDS as _LXMF_UPSERT_FIELDS
from .messages_summaries import MessageSummariesMixin
from .messages_write import MessageWriteMixin
from .provider import DatabaseProvider


class MessageDAO(
    MessageWriteMixin,
    MessageSummariesMixin,
    MessageRetentionMixin,
    MessageReadMixin,
    MessageReadStateMixin,
    MessageDeliveryMixin,
    MessageForwardingMixin,
    MessageFoldersMixin,
):
    def __init__(self, provider: DatabaseProvider):
        self.provider = provider
        self._lxmf_columns_cache = None
        self._lxmf_upsert_fields_cache = None
        self._conversation_page_columns_cache = None

    def _provider_in_transaction(self) -> bool:
        try:
            return self.provider.connection.in_transaction is True
        except Exception:
            return False

    @contextmanager
    def _write_transaction(self):
        """Hold BEGIN IMMEDIATE unless this thread is already in a transaction.

        Provider.__exit__ always commits or rolls back, so a nested
        with self.provider block would finish the outer unit of work early.
        """
        if self._provider_in_transaction():
            yield
            return
        with self.provider:
            yield
