import { KeyboardEvent, MouseEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Link,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Popover,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddReactionOutlinedIcon from '@mui/icons-material/AddReactionOutlined';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import ReplyOutlinedIcon from '@mui/icons-material/ReplyOutlined';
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
  ConversationMemberInfo,
  ReactionEmoji,
  ReactionSummary,
  ReadState,
  SUPPORTED_REACTION_EMOJIS,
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
  const { showSuccess, showError } = useToast();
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
  const [members, setMembers] = useState<ConversationMemberInfo[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [attachmentsEnabled, setAttachmentsEnabled] = useState(false);
  const [pickerAnchor, setPickerAnchor] = useState<{ el: HTMLElement; messageId: string } | null>(null);
  const [reactingMessageId, setReactingMessageId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [reactionDetails, setReactionDetails] = useState<{
    messageId: string;
    reactions: ReactionSummary[];
    activeTab: string;
  } | null>(null);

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
    chatService
      .getConversationMembers(conversationId)
      .then((res) => setMembers(res.members ?? []))
      .catch(() => setMembers([]));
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

  useSocketEvent<{ conversationId: string; message: ChatMessage }>('chat:message:updated', (payload) => {
    if (payload.conversationId !== conversationId || !payload.message) return;
    setMessages((prev) => prev.map((m) => (m._id === payload.message._id ? payload.message : m)));
  });

  useSocketEvent<{ conversationId: string; messageId: string; message: ChatMessage }>(
    'chat:message:deleted',
    (payload) => {
      if (payload.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m._id === payload.messageId
            ? payload.message || { ...m, isDeleted: true, content: '', attachmentMetadata: undefined, reactions: [] }
            : m
        )
      );
    }
  );

  useSocketEvent<{ conversationId: string; messageId: string; reactions: ReactionSummary[] }>(
    'message:reaction:updated',
    (payload) => {
      if (payload.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) => (m._id === payload.messageId ? { ...m, reactions: payload.reactions } : m))
      );
      setReactionDetails((prev) =>
        prev && prev.messageId === payload.messageId
          ? { ...prev, reactions: payload.reactions }
          : prev
      );
    }
  );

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
      if (editingMsg) {
        const updated = await chatService.editMessage(conversationId, editingMsg._id, content);
        setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
        setEditingMsg(null);
        setDraft('');
        showSuccess('Message updated');
      } else {
        appendSent(
          await chatService.sendMessage(conversationId, {
            messageType: 'text',
            content,
            replyToMessageId: replyTo?._id,
          })
        );
        setDraft('');
        setReplyTo(null);
      }
    } catch (err) {
      showError(errorMessage(err, editingMsg ? 'Message could not be updated' : 'Message could not be sent'));
    } finally {
      setSending(false);
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    const text = msg.content?.trim() || msg.attachmentMetadata?.fileName || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showSuccess('Message copied');
    } catch {
      showError('Unable to copy message');
    }
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    try {
      const updated = await chatService.deleteMessage(conversationId, msg._id);
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? updated : m)));
      if (editingMsg?._id === msg._id) {
        setEditingMsg(null);
        setDraft('');
      }
      if (replyTo?._id === msg._id) setReplyTo(null);
      showSuccess('Message deleted');
    } catch (err) {
      showError(errorMessage(err, 'Unable to delete message'));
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

  const handleReact = async (messageId: string, emoji: ReactionEmoji) => {
    setPickerAnchor(null);
    if (reactingMessageId === messageId) return;
    setReactingMessageId(messageId);
    try {
      const res = await chatService.toggleReaction(conversationId, messageId, emoji);
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, reactions: res.reactions } : m))
      );
      setReactionDetails((prev) =>
        prev && prev.messageId === messageId ? { ...prev, reactions: res.reactions } : prev
      );
    } catch (err) {
      showError(errorMessage(err, 'Failed to update reaction'));
    } finally {
      setReactingMessageId(null);
    }
  };

  const handleRemoveOwnReaction = async (messageId: string) => {
    if (reactingMessageId === messageId) return;
    setReactingMessageId(messageId);
    try {
      const res = await chatService.removeReaction(conversationId, messageId);
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, reactions: res.reactions } : m))
      );
      setReactionDetails((prev) =>
        prev && prev.messageId === messageId ? { ...prev, reactions: res.reactions } : prev
      );
    } catch (err) {
      showError(errorMessage(err, 'Failed to remove reaction'));
    } finally {
      setReactingMessageId(null);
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
                  <MessageBubble
                    message={m}
                    mine={mine}
                    grouped={grouped}
                    currentUserId={user?.userId}
                    onOpenPicker={(e, msgId) => setPickerAnchor({ el: e.currentTarget, messageId: msgId })}
                    onOpenReactionDetails={(msgId, reactions, emoji) =>
                      setReactionDetails({ messageId: msgId, reactions, activeTab: emoji })
                    }
                    onReply={(msg) => {
                      setEditingMsg(null);
                      setReplyTo(msg);
                    }}
                    onEdit={(msg) => {
                      setReplyTo(null);
                      setEditingMsg(msg);
                      setDraft(msg.content);
                    }}
                    onDelete={(msg) => void handleDeleteMessage(msg)}
                    onCopy={(msg) => void handleCopyMessage(msg)}
                  />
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
      {mentionQuery !== null && members.length > 0 && (
        <Box
          sx={{
            maxHeight: 180,
            overflowY: 'auto',
            borderTop: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            px: 1,
            py: 0.5,
          }}
        >
          <Typography variant="caption" color="text.secondary" sx={{ px: 1 }}>
            Mention a member
          </Typography>
          <List dense disablePadding>
            {members
              .filter((m) => m.name.toLowerCase().includes(mentionQuery.toLowerCase()))
              .slice(0, 6)
              .map((m) => (
                <ListItem
                  key={m.employeeId || m.userId || m.name}
                  disablePadding
                  onClick={() => {
                    setDraft((prev) =>
                      prev.replace(/(?:^|\s)@([a-zA-Z0-9._ ]*)$/, (match) =>
                        `${match.startsWith(' ') ? ' ' : ''}@${m.name} `
                      )
                    );
                    setMentionQuery(null);
                  }}
                  sx={{
                    px: 1,
                    py: 0.5,
                    borderRadius: 1,
                    cursor: 'pointer',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <ListItemAvatar sx={{ minWidth: 32 }}>
                    <Avatar
                      src={m.profilePhotoUrl || undefined}
                      sx={{ width: 24, height: 24, fontSize: 11 }}
                    >
                      {m.initials}
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={m.name}
                    secondary={m.designation || m.role}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                    secondaryTypographyProps={{ variant: 'caption' }}
                  />
                </ListItem>
              ))}
          </List>
        </Box>
      )}
      {(replyTo || editingMsg) && (
        <Box
          sx={{
            px: 2,
            py: 0.75,
            bgcolor: '#EFF6FF',
            borderBottom: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Box sx={{ minWidth: 0, borderLeft: '3px solid', borderColor: 'primary.main', pl: 1.25 }}>
            <Typography variant="caption" fontWeight={700} color="primary.dark" display="block">
              {editingMsg
                ? 'Editing message'
                : `Replying to ${replyTo?.senderId ? `${replyTo.senderId.firstName} ${replyTo.senderId.lastName}` : 'message'}`}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap display="block">
              {editingMsg
                ? editingMsg.content
                : replyTo?.content || replyTo?.attachmentMetadata?.fileName || 'Attachment'}
            </Typography>
          </Box>
          <IconButton
            size="small"
            aria-label={editingMsg ? 'Cancel editing' : 'Cancel reply'}
            onClick={() => {
              if (editingMsg) {
                setEditingMsg(null);
                setDraft('');
              }
              setReplyTo(null);
            }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      )}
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
          placeholder="Write a message… Type @ to mention a member"
          value={draft}
          onChange={(e) => {
            const val = e.target.value.slice(0, 4000);
            setDraft(val);
            const match = val.match(/(?:^|\s)@([a-zA-Z0-9._ ]*)$/);
            setMentionQuery(match ? match[1] : null);
          }}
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

      <Popover
        open={Boolean(pickerAnchor)}
        anchorEl={pickerAnchor?.el ?? null}
        onClose={() => setPickerAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        slotProps={{
          paper: {
            sx: {
              px: 1,
              py: 0.5,
              borderRadius: 99,
              bgcolor: '#FFFFFF',
              boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
              border: '1px solid #CBD5E1',
            },
          },
        }}
      >
        {pickerAnchor && (
          <Stack direction="row" spacing={0.25} alignItems="center">
            {SUPPORTED_REACTION_EMOJIS.map((emoji) => {
              const targetMsg = messages.find((m) => m._id === pickerAnchor.messageId);
              const isSelected = Boolean(
                targetMsg?.reactions?.some(
                  (r) => r.emoji === emoji && user?.userId && r.userIds.includes(user.userId)
                )
              );
              return (
                <IconButton
                  key={emoji}
                  size="small"
                  aria-label={`React with ${emoji}`}
                  onClick={() => void handleReact(pickerAnchor.messageId, emoji)}
                  sx={{
                    fontSize: 19,
                    width: 34,
                    height: 34,
                    bgcolor: isSelected ? 'rgba(37, 99, 235, 0.16)' : 'transparent',
                    filter: isSelected ? 'none' : 'grayscale(45%) opacity(0.82)',
                    '&:hover': {
                      transform: 'scale(1.25)',
                      bgcolor: 'rgba(37, 99, 235, 0.12)',
                      filter: 'none',
                    },
                    transition: 'transform 120ms ease, filter 120ms ease, background-color 120ms ease',
                  }}
                >
                  {emoji}
                </IconButton>
              );
            })}
          </Stack>
        )}
      </Popover>

      <Dialog
        open={Boolean(reactionDetails)}
        onClose={() => setReactionDetails(null)}
        maxWidth="xs"
        fullWidth
      >
        {reactionDetails && (() => {
          const allReactions = reactionDetails.reactions;
          const totalCount = allReactions.reduce((sum, r) => sum + r.count, 0);
          const tabExists =
            reactionDetails.activeTab === 'all' ||
            allReactions.some((r) => r.emoji === reactionDetails.activeTab);
          const activeTab = tabExists ? reactionDetails.activeTab : 'all';
          const visibleRows =
            activeTab === 'all'
              ? allReactions.flatMap((r) => r.users.map((u) => ({ ...u, emoji: r.emoji })))
              : (allReactions.find((r) => r.emoji === activeTab)?.users ?? []).map((u) => ({
                  ...u,
                  emoji: activeTab as ReactionEmoji,
                }));
          const myReaction = allReactions.find(
            (r) => user?.userId && r.userIds.includes(user.userId)
          );

          return (
            <>
              <DialogTitle sx={{ pb: 1, pr: 5 }}>
                Message Reactions ({totalCount})
                <IconButton
                  aria-label="Close reactions"
                  onClick={() => setReactionDetails(null)}
                  sx={{ position: 'absolute', right: 8, top: 8 }}
                  size="small"
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </DialogTitle>
              <Tabs
                value={activeTab}
                onChange={(_, val: string) =>
                  setReactionDetails((prev) => (prev ? { ...prev, activeTab: val } : prev))
                }
                variant="scrollable"
                scrollButtons="auto"
                sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider', minHeight: 38 }}
              >
                <Tab label={`All (${totalCount})`} value="all" sx={{ minHeight: 38, py: 0.5 }} />
                {allReactions.map((r) => (
                  <Tab
                    key={r.emoji}
                    label={`${r.emoji} ${r.count}`}
                    value={r.emoji}
                    sx={{ minHeight: 38, py: 0.5 }}
                  />
                ))}
              </Tabs>
              <DialogContent sx={{ p: 0, maxHeight: 320 }}>
                {visibleRows.length === 0 ? (
                  <Box sx={{ py: 4, textAlign: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                      No reactions yet.
                    </Typography>
                  </Box>
                ) : (
                  <List dense disablePadding>
                    {visibleRows.map((row) => {
                      const isMe = row.userId === user?.userId;
                      return (
                        <ListItem
                          key={`${row.userId}-${row.emoji}`}
                          secondaryAction={
                            <Stack direction="row" spacing={0.5} alignItems="center">
                              <Typography fontSize={18}>{row.emoji}</Typography>
                              {isMe && (
                                <Button
                                  size="small"
                                  color="inherit"
                                  onClick={() => void handleRemoveOwnReaction(reactionDetails.messageId)}
                                >
                                  Remove
                                </Button>
                              )}
                            </Stack>
                          }
                        >
                          <ListItemAvatar>
                            <Avatar src={row.profilePhotoUrl} sx={{ width: 32, height: 32, fontSize: 12 }}>
                              {row.initials}
                            </Avatar>
                          </ListItemAvatar>
                          <ListItemText
                            primary={isMe ? `${row.name} (You)` : row.name}
                            secondary={[row.designation, row.department].filter(Boolean).join(' · ') || undefined}
                          />
                        </ListItem>
                      );
                    })}
                  </List>
                )}
                {myReaction && (
                  <Box sx={{ px: 2, py: 1, borderTop: '1px solid', borderColor: 'divider', bgcolor: '#F8FAFC' }}>
                    <Typography variant="caption" color="text.secondary">
                      Your reaction: {myReaction.emoji} — tap Remove above or pick another emoji to change.
                    </Typography>
                  </Box>
                )}
              </DialogContent>
            </>
          );
        })()}
      </Dialog>
    </Box>
  );
};

const MessageBubble = ({
  message,
  mine,
  grouped,
  currentUserId,
  onOpenPicker,
  onOpenReactionDetails,
  onReply,
  onEdit,
  onDelete,
  onCopy,
}: {
  message: ChatMessage;
  mine: boolean;
  grouped: boolean;
  currentUserId?: string;
  onOpenPicker: (e: MouseEvent<HTMLElement>, messageId: string) => void;
  onOpenReactionDetails: (messageId: string, reactions: ReactionSummary[], emoji: string) => void;
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onCopy: (message: ChatMessage) => void;
}) => {
  const sender = message.senderId;
  const att = message.attachmentMetadata;
  const reactions = message.reactions ?? [];
  const replySource = message.replyToMessageId;
  if (message.messageType === 'system') {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', my: 1 }}>
        <Chip
          size="small"
          variant="outlined"
          label={`${message.content} · ${new Date(message.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`}
          sx={{
            bgcolor: 'rgba(148, 163, 184, 0.12)',
            borderColor: 'divider',
            color: 'text.secondary',
            fontSize: 12,
            height: 'auto',
            py: 0.35,
            '& .MuiChip-label': { whiteSpace: 'normal', textAlign: 'center' },
          }}
        />
      </Box>
    );
  }
  return (
    <Stack
      direction={mine ? 'row-reverse' : 'row'}
      spacing={1}
      alignItems="flex-end"
      sx={{
        mt: grouped ? 0 : 1,
        '& .msg-actions': { opacity: { xs: 0.85, sm: 0 }, transition: 'opacity 150ms ease' },
        '&:hover .msg-actions, &:focus-within .msg-actions': { opacity: 1 },
      }}
    >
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
        <Stack direction={mine ? 'row-reverse' : 'row'} alignItems="center" spacing={0.5}>
          <Box
            sx={{
              px: 1.5,
              py: 1,
              borderRadius: 2.5,
              borderBottomRightRadius: mine ? 6 : undefined,
              borderBottomLeftRadius: mine ? undefined : 6,
              bgcolor: message.isDeleted
                ? 'rgba(148, 163, 184, 0.14)'
                : mine
                  ? 'primary.main'
                  : 'background.paper',
              color: message.isDeleted
                ? 'text.secondary'
                : mine
                  ? 'primary.contrastText'
                  : 'text.primary',
              border: mine && !message.isDeleted ? 'none' : '1px solid',
              borderColor: 'divider',
              wordBreak: 'break-word',
            }}
          >
            {message.isDeleted ? (
              <Typography variant="body2" sx={{ fontStyle: 'italic' }}>
                This message was deleted
              </Typography>
            ) : (
              <>
                {replySource && (
                  <Box
                    sx={{
                      mb: 0.75,
                      px: 1,
                      py: 0.5,
                      borderRadius: 1,
                      borderLeft: '3px solid',
                      borderColor: mine ? 'rgba(255,255,255,0.75)' : 'primary.main',
                      bgcolor: mine ? 'rgba(255,255,255,0.14)' : 'rgba(30, 64, 175, 0.06)',
                    }}
                  >
                    <Typography
                      variant="caption"
                      fontWeight={700}
                      display="block"
                      sx={{ color: mine ? 'rgba(255,255,255,0.92)' : 'primary.dark' }}
                    >
                      {replySource.senderId
                        ? `${replySource.senderId.firstName} ${replySource.senderId.lastName}`
                        : 'Message'}
                    </Typography>
                    <Typography
                      variant="caption"
                      noWrap
                      display="block"
                      sx={{ opacity: 0.85, maxWidth: 260 }}
                    >
                      {replySource.isDeleted
                        ? 'This message was deleted'
                        : replySource.content || 'Attachment'}
                    </Typography>
                  </Box>
                )}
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
                    {message.content.split(/(@[A-Za-z0-9_]+(?:\s[A-Za-z0-9_]+)?)/g).map((part, idx) =>
                      part.startsWith('@') ? (
                        <Box
                          key={idx}
                          component="span"
                          sx={{
                            fontWeight: 700,
                            px: 0.5,
                            borderRadius: 0.75,
                            bgcolor: mine ? 'rgba(255,255,255,0.22)' : 'rgba(30, 64, 175, 0.12)',
                            color: mine ? '#fff' : 'primary.dark',
                          }}
                        >
                          {part}
                        </Box>
                      ) : (
                        part
                      )
                    )}
                  </Typography>
                )}
              </>
            )}
            <Typography
              variant="caption"
              sx={{ display: 'block', textAlign: 'right', mt: 0.25, opacity: 0.75, fontSize: 11 }}
            >
              {message.editedAt && !message.isDeleted ? 'edited · ' : ''}
              {new Date(message.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
            </Typography>
          </Box>
          {!message.isDeleted && (
            <Stack
              className="msg-actions"
              direction="row"
              spacing={0.25}
              sx={{
                flexShrink: 0,
                bgcolor: 'background.paper',
                border: '1px solid #CBD5E1',
                borderRadius: 99,
                px: 0.5,
                py: 0.25,
                boxShadow: '0 2px 6px rgba(15,23,42,0.08)',
              }}
            >
              <Tooltip title="React">
                <IconButton
                  size="small"
                  aria-label="React to message"
                  onClick={(e) => onOpenPicker(e, message._id)}
                  sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main', bgcolor: 'action.hover' } }}
                >
                  <AddReactionOutlinedIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Reply">
                <IconButton
                  size="small"
                  aria-label="Reply to message"
                  onClick={() => onReply(message)}
                  sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main', bgcolor: 'action.hover' } }}
                >
                  <ReplyOutlinedIcon sx={{ fontSize: 17 }} />
                </IconButton>
              </Tooltip>
              {message.content && (
                <Tooltip title="Copy text">
                  <IconButton
                    size="small"
                    aria-label="Copy message"
                    onClick={() => onCopy(message)}
                    sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main', bgcolor: 'action.hover' } }}
                  >
                    <ContentCopyOutlinedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}
              {mine && message.messageType === 'text' && (
                <Tooltip title="Edit message">
                  <IconButton
                    size="small"
                    aria-label="Edit message"
                    onClick={() => onEdit(message)}
                    sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main', bgcolor: 'action.hover' } }}
                  >
                    <EditOutlinedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}
              {mine && (
                <Tooltip title="Delete message">
                  <IconButton
                    size="small"
                    aria-label="Delete message"
                    onClick={() => onDelete(message)}
                    sx={{ color: 'text.secondary', '&:hover': { color: 'error.main', bgcolor: 'rgba(220,38,38,0.08)' } }}
                  >
                    <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}
            </Stack>
          )}
        </Stack>
        {!message.isDeleted && reactions.length > 0 && (
          <Stack
            direction="row"
            spacing={0.5}
            flexWrap="wrap"
            useFlexGap
            justifyContent={mine ? 'flex-end' : 'flex-start'}
            sx={{ mt: 0.5 }}
          >
            {reactions.map((r) => {
              const mineReacted = Boolean(currentUserId && r.userIds.includes(currentUserId));
              return (
                <Tooltip
                  key={r.emoji}
                  title={r.users.map((u) => u.name).slice(0, 5).join(', ') + (r.users.length > 5 ? ` +${r.users.length - 5}` : '')}
                >
                  <Chip
                    size="small"
                    label={`${r.emoji} ${r.count}`}
                    onClick={() => onOpenReactionDetails(message._id, reactions, r.emoji)}
                    variant={mineReacted ? 'filled' : 'outlined'}
                    color={mineReacted ? 'primary' : 'default'}
                    sx={{
                      height: 25,
                      fontSize: 12.5,
                      fontWeight: mineReacted ? 700 : 500,
                      cursor: 'pointer',
                      bgcolor: mineReacted ? '#DBEAFE' : '#E2E8F0',
                      color: mineReacted ? '#1E3A8A' : '#0F172A',
                      border: '1px solid',
                      borderColor: mineReacted ? '#2563EB' : '#94A3B8',
                      '&:hover': {
                        bgcolor: mineReacted ? '#BFDBFE' : '#CBD5E1',
                      },
                      '& .MuiChip-label': { px: 0.9 },
                    }}
                  />
                </Tooltip>
              );
            })}
          </Stack>
        )}
      </Box>
    </Stack>
  );
};
