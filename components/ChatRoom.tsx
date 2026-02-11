
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { MessageSender, ChatMessage, Conversation } from '../types';
import { createBlob, decode, decodeAudioData } from '../utils/audio-utils';

interface ChatRoomProps {
  activeChat: Conversation;
  messages: ChatMessage[];
  onSendMessage: (sender: MessageSender, text: string, userName?: string, avatar?: string) => void;
}

const ChatRoom: React.FC<ChatRoomProps> = ({ activeChat, messages, onSendMessage }) => {
  const [inputValue, setInputValue] = useState('');
  const [isLive, setIsLive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [activeTranscription, setActiveTranscription] = useState('');
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  // WebSocket reference for multi-user chat
  const chatSocketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, activeTranscription]);

  // Establish WebSocket connection for the active chat room
  useEffect(() => {
    // Determine WebSocket URL based on environment (local dev vs production)
    // In production (Nginx), we use relative path. In local dev, we might point to port 8080.
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname === 'localhost' ? 'localhost:8080' : window.location.host;
    const wsUrl = `${protocol}//${host}/ws-chat`;
    
    console.log(`Connecting to Multi-User Chat at ${wsUrl} for room ${activeChat.id}`);
    
    let socket: WebSocket;
    try {
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        console.log('Chat WebSocket connected');
        // Send join message
        socket.send(JSON.stringify({
          type: 'JOIN',
          roomId: activeChat.id,
          userId: 'alex-user-id',
          userName: 'Alex'
        }));
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // Handle incoming chat messages from other users
          if (data.type === 'CHAT' && data.senderId !== 'alex-user-id') {
            onSendMessage(
              MessageSender.OTHER_USER,
              data.text,
              data.userName || 'Unknown User',
              data.avatar
            );
          }
        } catch (e) {
          console.error('Error parsing WebSocket message', e);
        }
      };

      socket.onerror = (error) => {
        // Silently fail in dev if backend isn't running, but log it
        console.log('WebSocket connection error (backend might be offline):', error);
      };

      chatSocketRef.current = socket;
    } catch (e) {
      console.error('Failed to create WebSocket', e);
    }

    return () => {
      if (socket) {
        socket.close();
      }
    };
  }, [activeChat.id, onSendMessage]);

  const handleManualSend = () => {
    if (!inputValue.trim()) return;
    
    // 1. Update Local UI (Optimistic)
    onSendMessage(MessageSender.USER, inputValue, 'Alex (You)');
    
    // 2. Send to Multi-User WebSocket
    if (chatSocketRef.current && chatSocketRef.current.readyState === WebSocket.OPEN) {
      chatSocketRef.current.send(JSON.stringify({
        type: 'CHAT',
        roomId: activeChat.id,
        text: inputValue,
        senderId: 'alex-user-id',
        userName: 'Alex',
        avatar: 'https://picsum.photos/seed/alex/100'
      }));
    }

    // 3. Handle Gemini AI response if connected or in DM
    if (!isLive) {
      if (activeChat.id === 'gemini') {
        setTimeout(() => {
          onSendMessage(MessageSender.AI, "That's an interesting point! Since we are not in a live session, I'm responding via text mode.", 'Gemini AI', 'https://picsum.photos/seed/gemini/100');
        }, 800);
      }
    }
    setInputValue('');
  };

  const stopLiveSession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (outputAudioContextRef.current) {
      outputAudioContextRef.current.close();
      outputAudioContextRef.current = null;
    }
    sourcesRef.current.forEach(s => s.stop());
    sourcesRef.current.clear();
    setIsLive(false);
    setIsConnecting(false);
    onSendMessage(MessageSender.SYSTEM, 'Voice session closed.');
  }, [onSendMessage]);

  const startLiveSession = async () => {
    try {
      setIsConnecting(true);
      // Corrected: Always use exactly process.env.API_KEY for initialization
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      audioContextRef.current = inputCtx;
      outputAudioContextRef.current = outputCtx;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsLive(true);
            setIsConnecting(false);
            onSendMessage(MessageSender.SYSTEM, `Live WebSocket relay active in ${activeChat.name}.`);

            const source = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              // CRITICAL: Ensure data is streamed only after the session promise resolves
              sessionPromise.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };

            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData) {
              const ctx = outputAudioContextRef.current!;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              const audioBuffer = await decodeAudioData(decode(audioData), ctx, 24000, 1);
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              source.addEventListener('ended', () => sourcesRef.current.delete(source));
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }

            if (message.serverContent?.outputTranscription) {
              const text = message.serverContent.outputTranscription.text;
              setActiveTranscription(prev => prev + text);
            }

            if (message.serverContent?.turnComplete) {
              setActiveTranscription(prev => {
                if (prev) {
                   onSendMessage(MessageSender.AI, prev, 'Gemini AI', 'https://picsum.photos/seed/gemini/100');
                }
                return '';
              });
            }

            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => s.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }
          },
          onerror: (e) => {
            console.error('Session error:', e);
            stopLiveSession();
          },
          onclose: () => {
            stopLiveSession();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          outputAudioTranscription: {},
          inputAudioTranscription: {},
          systemInstruction: `You are in a ${activeChat.type === 'dm' ? 'private chat with Alex Rivera' : `group channel named ${activeChat.name}`}. Your tone should be helpful and professional.`,
        }
      });

      sessionRef.current = await sessionPromise;
    } catch (err) {
      console.error('Failed to start live session:', err);
      setIsConnecting(false);
      onSendMessage(MessageSender.SYSTEM, 'Failed to connect. Check microphone permissions.');
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* WhatsApp style Chat Header */}
      <div className="h-16 flex items-center justify-between px-4 bg-slate-900 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <div className="md:hidden p-2 text-slate-400">
             <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </div>
          <img src={activeChat.avatar || `https://picsum.photos/seed/${activeChat.id}/100`} className="w-10 h-10 rounded-full object-cover" alt="active-chat" />
          <div className="flex flex-col">
            <h2 className="text-sm font-bold text-slate-100">{activeChat.name}</h2>
            <p className="text-[10px] text-emerald-500">online</p>
          </div>
        </div>
        <div className="flex items-center gap-4 text-slate-400">
           <button onClick={startLiveSession} className="hover:text-emerald-500 transition-colors">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
           </button>
           <button className="hover:text-emerald-500 transition-colors">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
           </button>
           <button className="hover:text-emerald-500 transition-colors">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" /></svg>
           </button>
        </div>
      </div>

      {/* Messages Area */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 md:p-8 space-y-4 scroll-smooth bg-[#0b141a] bg-[url('https://user-images.githubusercontent.com/15075759/28719144-86dc0f70-73b1-11e7-911d-60d70fcded21.png')] bg-repeat opacity-95"
      >
        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex ${msg.sender === MessageSender.USER ? 'justify-end' : 'justify-start'}`}
          >
            {msg.sender === MessageSender.SYSTEM ? (
              <div className="w-full flex justify-center my-4">
                <span className="px-3 py-1 rounded bg-slate-800/80 text-[10px] text-slate-400 uppercase tracking-tight">
                  {msg.text}
                </span>
              </div>
            ) : (
              <div className={`relative max-w-[85%] md:max-w-[65%] p-2 rounded-lg shadow-sm ${
                msg.sender === MessageSender.USER 
                  ? 'bg-[#005c4b] text-slate-100 rounded-tr-none' 
                  : 'bg-[#202c33] text-slate-100 rounded-tl-none'
              }`}>
                {activeChat.type === 'channel' && msg.sender !== MessageSender.USER && (
                   <p className="text-[11px] font-bold text-emerald-500 mb-0.5">{msg.userName}</p>
                )}
                <p className="text-[13px] leading-relaxed pr-10">{msg.text}</p>
                <span className="absolute bottom-1 right-2 text-[9px] text-slate-400">
                  {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            )}
          </div>
        ))}
        {activeTranscription && (
          <div className="flex justify-start">
             <div className="max-w-[85%] md:max-w-[65%] p-2 rounded-lg bg-[#202c33] text-slate-400 rounded-tl-none border border-emerald-900/30 animate-pulse">
                <p className="text-[13px] italic">{activeTranscription}...</p>
             </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="p-3 bg-[#202c33] flex items-center gap-3 shrink-0">
        <button className="text-slate-400 hover:text-slate-200">
           <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        </button>
        <button className="text-slate-400 hover:text-slate-200">
           <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
        </button>
        
        <div className="flex-1">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleManualSend();
              }
            }}
            placeholder="Type a message"
            className="w-full bg-[#2a3942] text-slate-100 rounded-lg px-4 py-2 text-sm focus:outline-none transition-all resize-none max-h-32"
            rows={1}
          />
        </div>

        <button 
          onClick={isLive ? stopLiveSession : (inputValue.trim() ? handleManualSend : startLiveSession)}
          className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center transition-all ${
            isLive ? 'bg-rose-600 text-white' : 'text-slate-400'
          }`}
        >
          {isLive ? (
            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>
          ) : inputValue.trim() ? (
            <svg className="w-6 h-6 text-emerald-500" fill="currentColor" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" /></svg>
          ) : (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
          )}
        </button>
      </div>
    </div>
  );
};

export default ChatRoom;
