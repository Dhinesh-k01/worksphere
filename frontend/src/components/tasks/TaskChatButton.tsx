import { MouseEvent, useState } from 'react';
import { CircularProgress, IconButton, Tooltip } from '@mui/material';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import { AxiosError } from 'axios';
import { NavigateFunction, useNavigate } from 'react-router-dom';
import { useToast } from '../common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { chatService } from '../../services/chatService';

export const openProjectChat = async (
  projectId: string,
  navigate: NavigateFunction,
  showError: (msg: string) => void
) => {
  try {
    const conversation = await chatService.getProjectConversation(projectId);
    navigate(`/chat?c=${conversation._id}`);
  } catch (err) {
    const msg =
      (err as AxiosError<{ message?: string }>).response?.data?.message ||
      'You do not have access to this project chat';
    showError(msg);
  }
};

interface TaskChatButtonProps {
  projectId?: string | null;
  projectName?: string;
  size?: 'small' | 'medium';
}

export const TaskChatButton = ({
  projectId,
  projectName,
  size = 'small',
}: TaskChatButtonProps) => {
  const navigate = useNavigate();
  const { showError } = useToast();
  const { hasPermission } = usePermission();
  const [opening, setOpening] = useState(false);

  const canChat = hasPermission('chat.project');

  if (!projectId) {
    return (
      <Tooltip title="No project conversation available.">
        <span>
          <IconButton
            size={size}
            disabled
            aria-label="No project conversation available"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <ChatOutlinedIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    );
  }

  const handleClick = async (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (!canChat) {
      showError('You do not have permission to access project chat');
      return;
    }
    if (opening) return;
    setOpening(true);
    try {
      await openProjectChat(projectId, navigate, showError);
    } finally {
      setOpening(false);
    }
  };

  return (
    <Tooltip title={projectName ? `Open ${projectName} chat` : 'Open project chat'}>
      <span>
        <IconButton
          size={size}
          color="primary"
          aria-label={projectName ? `Open ${projectName} project chat` : 'Open project chat'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => void handleClick(e)}
          disabled={opening}
        >
          {opening ? <CircularProgress size={16} /> : <ChatOutlinedIcon fontSize="small" />}
        </IconButton>
      </span>
    </Tooltip>
  );
};
