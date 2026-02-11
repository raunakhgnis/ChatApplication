
import React from 'react';
import { UserProfile } from '../types';

interface SidebarProps {
  users: UserProfile[];
  channels: { id: string, name: string, avatar?: string }[];
  activeId: string;
  onSelectChat: (id: string, name: string, type: 'dm' | 'channel', avatar?: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ users, channels, activeId, onSelectChat }) => {
  return (
    <aside className="flex flex-col w-80 bg-slate-900 border-r border-slate-800 z-10 shrink-0">
      <div className="p-4 bg-slate-800/50">
        <div className="relative">
          <input 
            type="text" 
            placeholder="Search or start new chat" 
            className="w-full bg-slate-900 text-slate-300 text-sm px-4 py-2 rounded-lg border border-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 transition-all"
          />
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto">
        <div className="py-2">
          <h3 className="px-4 text-[11px] font-bold text-emerald-500 uppercase tracking-widest mb-2 mt-2">Channels</h3>
          <ul className="space-y-0.5 px-2">
            {channels.map(channel => (
              <li 
                key={channel.id}
                onClick={() => onSelectChat(channel.id, channel.name, 'channel', channel.avatar)}
                className={`flex items-center gap-3 px-3 py-3 rounded-lg cursor-pointer transition-all ${
                  activeId === channel.id ? 'bg-slate-800' : 'hover:bg-slate-800/50'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-400">
                  #
                </div>
                <div className="flex-1 min-w-0">
                   <p className="text-sm font-medium text-slate-200 truncate">{channel.name}</p>
                   <p className="text-xs text-slate-500 truncate">Group chat</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="py-2">
          <h3 className="px-4 text-[11px] font-bold text-emerald-500 uppercase tracking-widest mb-2 mt-4">Messages</h3>
          <ul className="space-y-0.5 px-2">
            {users.map((user) => (
              <li 
                key={user.id} 
                onClick={() => onSelectChat(user.id, user.name, 'dm', user.avatar)}
                className={`flex items-center gap-3 px-3 py-3 rounded-lg cursor-pointer transition-all ${
                  activeId === user.id ? 'bg-slate-800' : 'hover:bg-slate-800/50'
                }`}
              >
                <div className="relative shrink-0">
                  <img src={user.avatar} className="w-12 h-12 rounded-full object-cover" alt={user.name} />
                  <div className={`absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full border-2 border-slate-900 ${
                    user.status === 'online' ? 'bg-emerald-500' : 
                    user.status === 'busy' ? 'bg-amber-500' : 'bg-slate-500'
                  }`}></div>
                </div>
                <div className="flex-1 min-w-0 border-b border-slate-800/50 pb-2">
                  <div className="flex justify-between items-baseline mb-0.5">
                    <span className="text-sm font-semibold text-slate-200 truncate">{user.name}</span>
                    <span className="text-[10px] text-slate-500">{user.lastMessageTime}</span>
                  </div>
                  <p className="text-xs text-slate-400 truncate leading-tight">{user.lastMessage}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
