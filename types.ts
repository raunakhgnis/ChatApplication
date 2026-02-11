
export enum MessageSender {
  USER = 'USER',
  AI = 'AI',
  SYSTEM = 'SYSTEM',
  OTHER_USER = 'OTHER_USER'
}

export interface ChatMessage {
  id: string;
  sender: MessageSender;
  text: string;
  timestamp: Date;
  userName?: string;
  avatar?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'busy' | 'offline';
  lastMessage?: string;
  lastMessageTime?: string;
}

export interface Conversation {
  id: string;
  type: 'dm' | 'channel';
  name: string;
  avatar?: string;
  messages: ChatMessage[];
}
