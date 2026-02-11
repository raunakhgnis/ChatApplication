
import React, { useState, useCallback, useMemo } from 'react';
import { MessageSender, ChatMessage, UserProfile, Conversation } from './types';
import ChatRoom from './components/ChatRoom';
import Sidebar from './components/Sidebar';
import Header from './components/Header';

const INITIAL_USERS: UserProfile[] = [
  { id: 'gemini', name: 'Gemini AI', avatar: 'https://picsum.photos/seed/gemini/100', status: 'online', lastMessage: 'How can I help you today?', lastMessageTime: '10:45 AM' },
  { id: 'jordan', name: 'Jordan Lee', avatar: 'https://picsum.photos/seed/user2/100', status: 'online', lastMessage: 'Check the new designs.', lastMessageTime: '09:30 AM' },
  { id: 'taylor', name: 'Taylor Smith', avatar: 'https://picsum.photos/seed/user3/100', status: 'busy', lastMessage: 'See you at the meeting!', lastMessageTime: 'Yesterday' },
];

const INITIAL_CHANNELS = [
  { id: 'general', name: 'general-ai', avatar: 'https://picsum.photos/seed/general/100' },
  { id: 'project', name: 'project-lumina', avatar: 'https://picsum.photos/seed/project/100' },
];

const App: React.FC = () => {
  const [activeChatId, setActiveChatId] = useState<string>('gemini');
  
  // Initialize with some mock data for different rooms
  const [conversations, setConversations] = useState<Record<string, Conversation>>({
    'gemini': {
      id: 'gemini',
      type: 'dm',
      name: 'Gemini AI',
      avatar: 'https://picsum.photos/seed/gemini/100',
      messages: [
        { id: '1', sender: MessageSender.AI, text: 'Hi! I am Gemini, your collaborative AI assistant.', timestamp: new Date(), userName: 'Gemini AI', avatar: 'https://picsum.photos/seed/gemini/100' }
      ]
    },
    'jordan': {
      id: 'jordan',
      type: 'dm',
      name: 'Jordan Lee',
      avatar: 'https://picsum.photos/seed/user2/100',
      messages: [
        { id: 'j1', sender: MessageSender.OTHER_USER, text: 'Hey Alex, check the new designs.', timestamp: new Date(), userName: 'Jordan Lee', avatar: 'https://picsum.photos/seed/user2/100' }
      ]
    },
    'general': {
      id: 'general',
      type: 'channel',
      name: 'general-ai',
      messages: [
        { id: 'g1', sender: MessageSender.SYSTEM, text: 'You joined #general-ai', timestamp: new Date() }
      ]
    }
  });

  // Fixed TypeScript inference error by explicitly typing the useMemo return value to Conversation
  const activeChat = useMemo((): Conversation => {
    return conversations[activeChatId] || {
      id: activeChatId,
      name: 'Unknown',
      messages: [],
      type: 'dm'
    };
  }, [activeChatId, conversations]);

  const addMessage = useCallback((sender: MessageSender, text: string, userName?: string, avatar?: string) => {
    const newMessage: ChatMessage = {
      id: Math.random().toString(36).substring(7),
      sender,
      text,
      timestamp: new Date(),
      userName,
      avatar,
    };

    setConversations(prev => ({
      ...prev,
      [activeChatId]: {
        ...prev[activeChatId],
        messages: [...(prev[activeChatId]?.messages || []), newMessage]
      }
    }));
  }, [activeChatId]);

  const handleSelectChat = (id: string, name: string, type: 'dm' | 'channel', avatar?: string) => {
    if (!conversations[id]) {
      setConversations(prev => ({
        ...prev,
        [id]: { id, name, type, avatar, messages: [] }
      }));
    }
    setActiveChatId(id);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-slate-950 text-slate-100">
      <Header />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar 
          users={INITIAL_USERS} 
          channels={INITIAL_CHANNELS}
          activeId={activeChatId}
          onSelectChat={handleSelectChat}
        />
        <main className="flex-1 relative flex flex-col min-w-0 bg-[#0b141a]">
          <ChatRoom 
            activeChat={activeChat}
            messages={activeChat.messages} 
            onSendMessage={addMessage} 
          />
        </main>
      </div>
    </div>
  );
};

export default App;
