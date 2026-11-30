import { KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Divider,
  IconButton,
  Link,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import SendIcon from '@mui/icons-material/Send';
import { AxiosError } from 'axios';
import { EmptyState } from '../common/EmptyState';
import { useToast } from '../common/ToastProvider';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  CHAT_ALLOWED_MIME,
  CHAT_MAX_FILE_BYTES,
  ChatMessage,
  chatService,
  ReadState,
} from '../../services/chatService';
import { joinRoom, leaveRoom } from '../../services/socket';
import { useAppDispatch } from '../../store/hooks';
import { setChatUnread } from '../../store/slices/notificationSlice';

const PAGE_SIZE = 30;

const initialsOf = (first?: string, last?: string) =>
  `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase() || '?';

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

interface ChatPanelProps {
  conversationId: string;
  height?: number | string;
  /** Called after messages are marked read so parents can refresh counters. */
  onRead?: () => void;
}

export const ChatPanel = ({ conversationId, height = 520, onRead }: ChatPanelProps) => {
  const { user } = useAuth();
  const { showError } = useToast();
  const dispatch = useAppDispatch();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [readStates, setReadStates] = useState<ReadState[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [attachmentsEnabled, setAttachmentsEnabled] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);
  const prependAnchor = useRef<number | null>(null);

  const markRead = useCallback(async () => {
    try {
      const res = await chatService.markRead(conversationId);
      dispatch(setChatUnread(res.totalUnread));
      onRead?.();
    } catch {
      // Non-critical
    }
  }, [conversationId, dispatch, onRead]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const page = await chatService.listMessages(conversationId, { limit: PAGE_SIZE });
      setMessages(page.items);
      setReadStates(page.readStates);
      setHasMore(page.hasMore);
      setCursor(page.nextCursor);
      stickToBottom.current = true;
      void markRead();
    } catch (err) {
      setLoadError(errorMessage(err, 'Unable to load messages'));
    } finally {
      setLoading(false);
    }
  }, [conversationId, markRead]);

  useEffect(() => {
    void loadInitial();
    void joinRoom('chat:join', conversationId);
    return () => leaveRoom('chat:leave', conversationId);
  }, [conversationId, loadInitial]);

  useEffect(() => {
    chatService
      .isStorageConfigured()
      .then(setAttachmentsEnabled)
      .catch(() => setAttachmentsEnabled(false));
  }, []);

  // Keep the view pinned to the newest message, or preserve position after loading older ones.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prependAnchor.current !== null) {
      el.scrollTop = el.scrollHeight - prependAnchor.current;
      prependAnchor.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  useSocketEvent<{ conversationId: string; message: ChatMessage }>('chat:message', (payload) => {
    if (payload.conversationId !== conversationId) return;
    setMessages((prev) => (prev.some((m) => m._id === payload.message._id) ? prev : [...prev, payload.message]));
    if (payload.message.senderId?._id !== user?.userId && document.visibilityState === 'visible') {
      void markRead();
    }
  });

  useSocketEvent<{ conversationId: string; userId: string; userName: string; lastReadAt: string }>(
    'chat:read',
    (payload) => {
      if (payload.conversationId !== conversationId || payload.userId === user?.userId) return;
      setReadStates((prev) => {
        const others = prev.filter((r) => r.userId?._id !== payload.userId);
        const [firstName, ...rest] = payload.userName.split(' ');
        return [
          ...others,
          {
            _id: payload.userId,
            userId: { _id: payload.userId, firstName, lastName: rest.join(' ') },
            lastReadAt: payload.lastReadAt,
          },
        ];
      });
    }
  );

  // Rejoin the room after a reconnect (rooms are per socket connection).
  useSocketEvent('connect', () => {
    void joinRoom('chat:join', conversationId);
    void loadInitial();
  });

  const loadOlder = async () => {
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await chatService.listMessages(conversationId, { before: cursor, limit: PAGE_SIZE });
      prependAnchor.current = scrollRef.current
        ? scrollRef.current.scrollHeight - scrollRef.current.scrollTop
        : null;
      setMessages((prev) => [...page.items, ...prev]);
      setHasMore(page.hasMore);
      setCursor(page.nextCursor);
    } catch (err) {
      showError(errorMessage(err, 'Unable to load earlier messages'));
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 40 && hasMore && !loadingOlder) void loadOlder();
  };

  const appendSent = (msg: ChatMessage) => {
    stickToBottom.current = true;
    setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
  };

  const send = async () => {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      appendSent(await chatService.sendMessage(conversationId, { messageType: 'text', content }));
      setDraft('');
    } catch (err) {
      showError(errorMessage(err, 'Message could not be sent'));
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  const onPickFile = async (file?: File) => {
    if (!file) return;
    if (!CHAT_ALLOWED_MIME.includes(file.type)) {
      showError('Unsupported file type. Use images, PDF, TXT or DOCX.');
      return;
    }
    if (file.size > CHAT_MAX_FILE_BYTES) {
      showError('Files must be 10 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const attachment = await chatService.uploadAttachment(file);
      const msg = await chatService.sendMessage(conversationId, {
        messageType: file.type.startsWith('image/') ? 'image' : 'file',
        content: draft.trim() || undefined,
        attachment,
      });
      appendSent(msg);
      setDraft('');
    } catch (err) {
      showError(errorMessage(err, 'Attachment upload failed'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // "Seen" indicator for my most recent message.
  const myLast = [...messages].reverse().find((m) => m.senderId?._id === user?.userId);
  const seenBy = myLast
    ? readStates.filter((r) => r.lastReadAt && new Date(r.lastReadAt) >= new Date(myLast.createdAt))
    : [];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height, minHeight: 320 }}>
      <Box
        ref={scrollRef}
        onScroll={handleScroll}
        sx={{ flex: 1, overflowY: 'auto', px: { xs: 1.5, sm: 2.5 }, py: 2, bgcolor: '#F8FAFC' }}
        role="log"
        aria-live="polite"
        aria-label="Messages"
      >
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
            <CircularProgress size={28} />
          </Box>
        ) : loadError ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void loadInitial()}>
                Retry
              </Button>
            }
          >
            {loadError}
          </Alert>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<ChatBubbleOutlineIcon fontSize="inherit" />}
            title="No messages yet"
            description="Start the conversation — everyone in this discussion will see it instantly."
          />
        ) : (
          <Stack spacing={0.75}>
            {hasMore && (
              <Box sx={{ textAlign: 'center', py: 1 }}>
                {loadingOlder ? (
                  <CircularProgress size={18} />
                ) : (
                  <Button size="small" onClick={() => void loadOlder()}>
                    Load earlier messages
                  </Button>
                )}
              </Box>
            )}
            {messages.map((m, i) => {
              const mine = m.senderId?._id === user?.userId;
              const prev = messages[i - 1];
              const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
              const grouped =
                !newDay &&
                prev?.senderId?._id === m.senderId?._id &&
                new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;
              return (
                <Box key={m._id}>
                  {newDay && (
                    <Divider sx={{ my: 1.5 }}>
                      <Typography variant="caption" color="text.secondary">
                        {dayLabel(m.createdAt)}
                      </Typography>
                    </Divider>
                  )}
                  <MessageBubble message={m} mine={mine} grouped={grouped} />
                  {m._id === myLast?._id && seenBy.length > 0 && (
                    <Stack direction="row" justifyContent="flex-end" alignItems="center" spacing={0.5} sx={{ mt: 0.25 }}>
                      <DoneAllIcon sx={{ fontSize: 14, color: 'primary.main' }} />
                      <Typography variant="caption" color="text.secondary">
                        Seen by{' '}
                        {seenBy
                          .slice(0, 3)
                          .map((r) => r.userId?.firstName)
                          .filter(Boolean)
                          .join(', ')}
                        {seenBy.length > 3 ? ` +${seenBy.length - 3}` : ''}
                      </Typography>
                    </Stack>
                  )}
                </Box>
              );
            })}
          </Stack>
        )}
      </Box>

      <Divider />
      <Stack direction="row" spacing={1} alignItems="flex-end" sx={{ p: 1.5, bgcolor: 'background.paper' }}>
        {attachmentsEnabled && (
          <>
            <input
              ref={fileRef}
              type="file"
              hidden
              accept={CHAT_ALLOWED_MIME.join(',')}
              onChange={(e) => void onPickFile(e.target.files?.[0])}
            />
            <Tooltip title="Attach image or file (max 10 MB)">
              <span>
                <IconButton
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading || sending}
                  aria-label="Attach file"
                >
                  {uploading ? <CircularProgress size={20} /> : <AttachFileIcon />}
                </IconButton>
              </span>
            </Tooltip>
          </>
        )}
        <TextField
          fullWidth
          multiline
          maxRows={5}
          size="small"
          placeholder="Write a message…  (Enter to send, Shift+Enter for a new line)"
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, 4000))}
          onKeyDown={onKeyDown}
          disabled={loading || Boolean(loadError)}
          inputProps={{ 'aria-label': 'Message' }}
        />
        <IconButton
          color="primary"
          onClick={() => void send()}
          disabled={!draft.trim() || sending}
          aria-label="Send message"
          sx={{ bgcolor: draft.trim() ? 'rgba(30,64,175,0.08)' : undefined }}
        >
          {sending ? <CircularProgress size={20} /> : <SendIcon />}
        </IconButton>
      </Stack>
    </Box>
  );
};

const MessageBubble = ({ message, mine, grouped }: { message: ChatMessage; mine: boolean; grouped: boolean }) => {
  const sender = message.senderId;
  const att = message.attachmentMetadata;
  return (
    <Stack direction={mine ? 'row-reverse' : 'row'} spacing={1} alignItems="flex-end" sx={{ mt: grouped ? 0 : 1 }}>
      <Box sx={{ width: 30, flexShrink: 0 }}>
        {!mine && !grouped && (
          <Avatar
            src={sender?.employeeId?.profilePhotoUrl}
            sx={{ width: 30, height: 30, fontSize: 12, bgcolor: 'secondary.main' }}
          >
            {initialsOf(sender?.firstName, sender?.lastName)}
          </Avatar>
        )}
      </Box>
      <Box sx={{ maxWidth: { xs: '82%', sm: '70%' } }}>
        {!mine && !grouped && (
          <Typography variant="caption" fontWeight={600} color="text.secondary" sx={{ ml: 0.5 }}>
            {sender ? `${sender.firstName} ${sender.lastName}` : 'Unknown'}
          </Typography>
        )}
        <Box
          sx={{
            px: 1.5,
            py: 1,
            borderRadius: 2.5,
            borderBottomRightRadius: mine ? 6 : undefined,
            borderBottomLeftRadius: mine ? undefined : 6,
            bgcolor: mine ? 'primary.main' : 'background.paper',
            color: mine ? 'primary.contrastText' : 'text.primary',
            border: mine ? 'none' : '1px solid',
            borderColor: 'divider',
            wordBreak: 'break-word',
          }}
        >
          {att && message.messageType === 'image' && (
            <Link href={att.fileUrl} target="_blank" rel="noreferrer">
              <Box
                component="img"
                src={att.fileUrl}
                alt={att.fileName}
                sx={{ display: 'block', maxWidth: '100%', maxHeight: 240, borderRadius: 1.5, mb: message.content ? 0.75 : 0 }}
              />
            </Link>
          )}
          {att && message.messageType === 'file' && (
            <Link
              href={att.fileUrl}
              target="_blank"
              rel="noreferrer"
              color="inherit"
              sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: message.content ? 0.75 : 0 }}
            >
              <InsertDriveFileOutlinedIcon fontSize="small" />
              <Typography variant="body2" sx={{ textDecoration: 'underline' }}>
                {att.fileName}
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.75 }}>
                {(att.sizeBytes / 1024).toFixed(0)} KB
              </Typography>
            </Link>
          )}
          {message.content && (
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
              {message.content}
            </Typography>
          )}
          <Typography
            variant="caption"
            sx={{ display: 'block', textAlign: 'right', mt: 0.25, opacity: 0.7, fontSize: 11 }}
          >
            {new Date(message.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
          </Typography>
        </Box>
      </Box>
    </Stack>
  );
};
