/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { 
  Send, 
  Plus, 
  MessageSquare, 
  Trash2, 
  X,
  Bot, 
  User, 
  Loader2,
  ChevronRight,
  Sparkles,
  Camera,
  Upload,
  Folder,
  Settings,
  LogOut,
  Search,
  FileText,
  Image as ImageIcon,
  Code2,
  Globe,
  Zap,
  Brain,
  Video,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { atomDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { cn } from './lib/utils';

// Types
declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

interface Message {
  id?: number;
  role: 'user' | 'model';
  content: string;
}

interface Chat {
  id: string;
  title: string;
  created_at: string;
}

interface UserData {
  id: string;
  username: string;
}

interface FileData {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  created_at: string;
}

export default function App() {
  const [user, setUser] = useState<UserData | null>(() => {
    const saved = localStorage.getItem('nexus_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [authMode, setAuthMode] = useState<'login' | 'chat'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [chats, setChats] = useState<Chat[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'chats' | 'files' | 'settings'>('chats');
  const [modelMode, setModelMode] = useState<'fast' | 'search' | 'think' | 'video'>('fast');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  
  const [files, setFiles] = useState<FileData[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<{ name: string, type: string, data: string, size: number }[]>([]);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const ai = useRef<GoogleGenAI | null>(null);

  const generateUUID = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  };

  const fetchChats = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/chats?userId=${user.id}`);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to fetch chats: ${res.status}. ${text.slice(0, 50)}`);
      }
      const data = await res.json();
      setChats(data);
    } catch (error) {
      console.error('Failed to fetch chats:', error);
    }
  }, [user]);

  const fetchFiles = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/files?userId=${user.id}`);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to fetch files: ${res.status}. ${text.slice(0, 50)}`);
      }
      const data = await res.json();
      setFiles(data);
    } catch (error) {
      console.error('Failed to fetch files:', error);
    }
  }, [user]);

  const fetchMessages = useCallback(async (chatId: string) => {
    try {
      const res = await fetch(`/api/chats/${chatId}/messages`);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Failed to fetch messages: ${res.status}. ${text.slice(0, 50)}`);
      }
      const data = await res.json();
      setMessages(data);
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  }, []);

  // Initialize Gemini
  useEffect(() => {
    if (process.env.GEMINI_API_KEY) {
      ai.current = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
    
    // Check for API key for Veo
    const checkApiKey = async () => {
      if (window.aistudio) {
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasApiKey(selected);
      }
    };
    checkApiKey();
  }, []);

  const openKeySelector = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  // Fetch data when user changes
  useEffect(() => {
    if (user) {
      fetchChats();
      fetchFiles();
      setAuthMode('chat');
    } else {
      setAuthMode('login');
    }
  }, [user, fetchChats, fetchFiles]);

  // Fetch messages when currentChatId changes
  useEffect(() => {
    if (currentChatId) {
      fetchMessages(currentChatId);
    } else {
      setMessages([]);
    }
  }, [currentChatId, fetchMessages]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: 'Unknown server error' }));
        throw new Error(errorData.error || `Login failed: ${res.status}`);
      }
      const data = await res.json();
      setUser(data);
      localStorage.setItem('nexus_user', JSON.stringify(data));
    } catch (error: any) {
      console.error('Login failed:', error);
      alert(error.message);
    }
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('nexus_user');
    setAuthMode('login');
  };

  const createNewChat = async () => {
    if (!user) return;
    const id = generateUUID();
    const title = 'New Conversation';
    try {
      await fetch('/api/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, title, userId: user.id }),
      });
      await fetchChats();
      setCurrentChatId(id);
      setActiveTab('chats');
    } catch (error) {
      console.error('Failed to create chat:', error);
    }
  };

  const deleteChat = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await fetch(`/api/chats/${id}`, { method: 'DELETE' });
      await fetchChats();
      if (currentChatId === id) {
        setCurrentChatId(null);
      }
    } catch (error) {
      console.error('Failed to delete chat:', error);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      setSelectedFiles(prev => [...prev, {
        name: file.name,
        type: file.type,
        data: base64,
        size: file.size
      }]);
    };
    reader.readAsDataURL(file);
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const startCamera = async () => {
    setIsCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
    }
  };

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream;
    stream?.getTracks().forEach(track => track.stop());
    setIsCameraOpen(false);
  };

  const takePhoto = () => {
    if (videoRef.current && canvasRef.current && user) {
      const context = canvasRef.current.getContext('2d');
      canvasRef.current.width = videoRef.current.videoWidth;
      canvasRef.current.height = videoRef.current.videoHeight;
      context?.drawImage(videoRef.current, 0, 0);
      const dataUrl = canvasRef.current.toDataURL('image/png');
      
      fetch('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: generateUUID(),
          name: `Photo_${Date.now()}.png`,
          mimeType: 'image/png',
          data: dataUrl,
          size: dataUrl.length,
          userId: user.id
        }),
      }).then(() => {
        fetchFiles();
        stopCamera();
      });
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading || !user) return;

    let chatId = currentChatId;
    if (!chatId) {
      const id = generateUUID();
      const title = input.slice(0, 30) + (input.length > 30 ? '...' : '');
      try {
        await fetch('/api/chats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, title, userId: user.id }),
        });
        await fetchChats();
        chatId = id;
        setCurrentChatId(id);
      } catch (error) {
        console.error('Failed to create chat:', error);
        return;
      }
    }

    const userMessage: Message = { role: 'user', content: input };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      // Upload selected files first
      for (const file of selectedFiles) {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: generateUUID(),
            name: file.name,
            mimeType: file.type,
            data: file.data,
            size: file.size,
            userId: user.id
          }),
        });
      }
      fetchFiles();
      const attachedFileNames = selectedFiles.map(f => f.name).join(', ');
      setSelectedFiles([]);

      await fetch(`/api/chats/${chatId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userMessage),
      });

      if (!ai.current) throw new Error('Gemini API not initialized');

      let modelContent = "";

      if (modelMode === 'video') {
        setIsVideoLoading(true);
        try {
          const veoAi = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
          let operation = await veoAi.models.generateVideos({
            model: 'veo-3.1-fast-generate-preview',
            prompt: input,
            config: {
              numberOfVideos: 1,
              resolution: '720p',
              aspectRatio: '16:9'
            }
          });

          while (!operation.done) {
            await new Promise(resolve => setTimeout(resolve, 5000));
            operation = await veoAi.operations.getVideosOperation({ operation: operation });
          }

          const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
          if (downloadLink) {
            modelContent = `Generated video: ${downloadLink}`;
            setVideoUrl(downloadLink);
          } else {
            modelContent = "Failed to generate video.";
          }
        } catch (err: any) {
          if (err.message.includes("Requested entity was not found")) {
            setHasApiKey(false);
            modelContent = "Please select a valid API key for video generation.";
          } else {
            throw err;
          }
        } finally {
          setIsVideoLoading(false);
        }
      } else {
        // Include file context if user mentions files or has attachments
        const attachmentContext = attachedFileNames ? `The user just attached these files: ${attachedFileNames}.` : '';
        const fileContext = files.length > 0 ? `The user has the following files in their library: ${files.map(f => f.name).join(', ')}.` : '';

        let model = "gemini-2.5-flash-lite";
        let config: any = {};

        if (modelMode === 'search') {
          model = "gemini-3-flash-preview";
          config.tools = [{ googleSearch: {} }];
        } else if (modelMode === 'think') {
          model = "gemini-3.1-pro-preview";
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
        }

        const response = await ai.current.models.generateContent({
          model,
          contents: [...messages, userMessage].map(m => ({
            role: m.role,
            parts: [{ text: m.content }]
          })),
          config: {
            ...config,
            systemInstruction: `You are BLAZZ AI. ${attachmentContext} ${fileContext} You can provide beautiful, colorful code for Python, Java, C, C++, and more. If asked to search, use the googleSearch tool. Always provide clear, helpful, and visually appealing responses.`
          }
        });

        modelContent = response.text || "I'm sorry, I couldn't generate a response.";
      }
      
      const modelMessage: Message = { role: 'model', content: modelContent };
      setMessages(prev => [...prev, modelMessage]);

      await fetch(`/api/chats/${chatId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modelMessage),
      });

    } catch (error) {
      console.error('Chat error:', error);
      setMessages(prev => [...prev, { role: 'model', content: 'Error: Failed to get response from AI.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  if (authMode === 'login') {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-4">
              <Sparkles className="w-10 h-10" />
            </div>
            <h1 className="text-3xl font-bold text-zinc-100">Welcome to BLAZZ AI</h1>
            <p className="text-zinc-500 mt-2">Sign in to your account</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Username</label>
              <input 
                type="text" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                placeholder="Enter your username"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Password</label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-3 text-zinc-100 focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                placeholder="••••••••"
                required
              />
            </div>
            <button 
              type="submit"
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold py-3 rounded-xl transition-all mt-4"
            >
              Get Started
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100 overflow-hidden">
      {/* Sidebar */}
      <aside
        className="w-72 border-r border-zinc-800 bg-zinc-900/50 flex flex-col z-20"
      >
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-emerald-400">
            <Sparkles className="w-5 h-5" />
            <span>BLAZZ AI</span>
          </div>
        </div>

        <div className="flex-1 flex flex-col min-h-0">
              {/* Tabs */}
              <div className="flex p-2 gap-1 border-b border-zinc-800">
                <button 
                  onClick={() => setActiveTab('chats')}
                  className={cn("flex-1 py-2 rounded-lg text-xs font-medium transition-all", activeTab === 'chats' ? "bg-zinc-800 text-zinc-100" : "text-zinc-500 hover:text-zinc-300")}
                >
                  Chats
                </button>
                <button 
                  onClick={() => setActiveTab('files')}
                  className={cn("flex-1 py-2 rounded-lg text-xs font-medium transition-all", activeTab === 'files' ? "bg-zinc-800 text-zinc-100" : "text-zinc-500 hover:text-zinc-300")}
                >
                  Files
                </button>
                <button 
                  onClick={() => setActiveTab('settings')}
                  className={cn("flex-1 py-2 rounded-lg text-xs font-medium transition-all", activeTab === 'settings' ? "bg-zinc-800 text-zinc-100" : "text-zinc-500 hover:text-zinc-300")}
                >
                  Settings
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-2">
                {activeTab === 'chats' && (
                  <div className="space-y-1">
                    <button
                      onClick={createNewChat}
                      className="w-full flex items-center gap-2 px-3 py-2 bg-emerald-500/10 text-emerald-400 rounded-xl text-sm font-medium hover:bg-emerald-500/20 transition-all mb-4"
                    >
                      <Plus className="w-4 h-4" />
                      New Chat
                    </button>
                    {chats.map((chat) => (
                      <button
                        key={chat.id}
                        onClick={() => setCurrentChatId(chat.id)}
                        className={cn(
                          "w-full group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition-all",
                          currentChatId === chat.id 
                            ? "bg-zinc-800 text-zinc-100" 
                            : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200"
                        )}
                      >
                        <MessageSquare className="w-4 h-4 flex-shrink-0" />
                        <span className="flex-1 truncate">{chat.title}</span>
                        <Trash2 
                          onClick={(e) => deleteChat(e, chat.id)}
                          className="w-4 h-4 opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all" 
                        />
                      </button>
                    ))}
                  </div>
                )}

                {activeTab === 'files' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col items-center justify-center p-3 border border-dashed border-zinc-700 rounded-xl hover:border-emerald-500 hover:bg-emerald-500/5 cursor-pointer transition-all">
                        <Upload className="w-5 h-5 text-zinc-500 mb-1" />
                        <span className="text-[10px] text-zinc-500">Upload File</span>
                        <input type="file" className="hidden" onChange={handleFileUpload} />
                      </label>
                      <label className="flex flex-col items-center justify-center p-3 border border-dashed border-zinc-700 rounded-xl hover:border-emerald-500 hover:bg-emerald-500/5 cursor-pointer transition-all">
                        <Folder className="w-5 h-5 text-zinc-500 mb-1" />
                        <span className="text-[10px] text-zinc-500">Upload Folder</span>
                        <input type="file" className="hidden" {...{ webkitdirectory: "true" } as any} onChange={(e) => {
                          const files = e.target.files;
                          if (files && user) {
                            Array.from(files).forEach(file => {
                              const reader = new FileReader();
                              reader.onload = async (event) => {
                                const base64 = event.target?.result as string;
                                setSelectedFiles(prev => [...prev, {
                                  name: file.webkitRelativePath || file.name,
                                  type: file.type,
                                  data: base64,
                                  size: file.size
                                }]);
                              };
                              reader.readAsDataURL(file);
                            });
                          }
                        }} />
                      </label>
                      <button 
                        onClick={startCamera}
                        className="col-span-2 flex items-center justify-center gap-2 p-3 border border-dashed border-zinc-700 rounded-xl hover:border-emerald-500 hover:bg-emerald-500/5 transition-all"
                      >
                        <Camera className="w-5 h-5 text-zinc-500" />
                        <span className="text-[10px] text-zinc-500">Take Photo</span>
                      </button>
                    </div>
                    <div className="space-y-1">
                      {files.map((file) => (
                        <div key={file.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-800/50 group transition-all">
                          <div className="w-8 h-8 rounded-lg bg-zinc-800 flex items-center justify-center text-zinc-500">
                            {file.mime_type.startsWith('image/') ? <ImageIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium truncate text-zinc-300">{file.name}</p>
                            <p className="text-[10px] text-zinc-600">{(file.size / 1024).toFixed(1)} KB</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'settings' && (
                  <div className="space-y-6 p-2">
                    <div className="space-y-4">
                      <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Account</h3>
                      <div className="p-3 bg-zinc-800/50 rounded-xl border border-zinc-800">
                        <p className="text-sm font-medium">{user?.username}</p>
                        <p className="text-xs text-zinc-500">Premium Member</p>
                      </div>
                      <button 
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 px-3 py-2 text-red-400 hover:bg-red-400/10 rounded-xl text-sm transition-all"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                    <div className="space-y-4">
                      <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Preferences</h3>
                      <div className="flex items-center justify-between p-2">
                        <span className="text-sm text-zinc-400">Dark Mode</span>
                        <div className="w-8 h-4 bg-emerald-500 rounded-full relative">
                          <div className="absolute right-0.5 top-0.5 w-3 h-3 bg-white rounded-full" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative min-w-0">
        {/* Header */}
        <header className="h-16 border-b border-zinc-800 flex items-center px-4 gap-4 bg-zinc-950/50 backdrop-blur-md sticky top-0 z-10">
          <div className="flex-1 flex items-center gap-2">
            <h2 className="font-medium text-zinc-300">
              {currentChatId ? chats.find(c => c.id === currentChatId)?.title : 'New Chat'}
            </h2>
          </div>
          <div className="flex items-center gap-1 bg-zinc-900/50 p-1 rounded-xl border border-zinc-800">
            <button 
              onClick={() => setModelMode('fast')}
              className={cn("p-1.5 rounded-lg transition-all flex items-center gap-1.5 text-xs font-medium", modelMode === 'fast' ? "bg-emerald-500 text-zinc-950" : "text-zinc-500 hover:text-zinc-300")}
              title="Fast AI (Gemini 2.5 Flash Lite)"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Fast</span>
            </button>
            <button 
              onClick={() => setModelMode('search')}
              className={cn("p-1.5 rounded-lg transition-all flex items-center gap-1.5 text-xs font-medium", modelMode === 'search' ? "bg-emerald-500 text-zinc-950" : "text-zinc-500 hover:text-zinc-300")}
              title="Search AI (Gemini 3 Flash with Search)"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search</span>
            </button>
            <button 
              onClick={() => setModelMode('think')}
              className={cn("p-1.5 rounded-lg transition-all flex items-center gap-1.5 text-xs font-medium", modelMode === 'think' ? "bg-emerald-500 text-zinc-950" : "text-zinc-500 hover:text-zinc-300")}
              title="Thinking AI (Gemini 3.1 Pro)"
            >
              <Brain className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Think</span>
            </button>
            <button 
              onClick={() => setModelMode('video')}
              className={cn("p-1.5 rounded-lg transition-all flex items-center gap-1.5 text-xs font-medium", modelMode === 'video' ? "bg-emerald-500 text-zinc-950" : "text-zinc-500 hover:text-zinc-300")}
              title="Video AI (Veo 3)"
            >
              <Video className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Video</span>
            </button>
          </div>
          <div className="flex items-center gap-2 ml-2">
            {!hasApiKey && modelMode === 'video' && (
              <button 
                onClick={openKeySelector}
                className="flex items-center gap-2 px-3 py-1.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-medium hover:bg-amber-500/20 transition-all"
              >
                <Settings className="w-3.5 h-3.5" />
                Select Key
              </button>
            )}
            <button className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-500 hover:text-zinc-300 transition-all">
              <Search className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-8">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-2">
                <Bot className="w-10 h-10" />
              </div>
              <h1 className="text-4xl font-bold tracking-tight text-zinc-100">
                Hello, {user?.username}!
              </h1>
              <p className="text-zinc-400 text-lg">
                I'm BLAZZ AI. I can write code, analyze your files, and search the web for you.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full mt-8">
                {[
                  "Write a colorful Python script",
                  "Search for the latest tech news",
                  "Create a 16:9 video of a neon cat",
                  "Explain quantum physics deeply"
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => {
                      setInput(suggestion);
                      if (suggestion.includes('Search')) setModelMode('search');
                      if (suggestion.includes('video')) setModelMode('video');
                      if (suggestion.includes('deeply')) setModelMode('think');
                    }}
                    className="p-4 text-left border border-zinc-800 rounded-2xl hover:bg-zinc-900 transition-colors group"
                  >
                    <p className="text-sm text-zinc-300 group-hover:text-zinc-100">{suggestion}</p>
                    <ChevronRight className="w-4 h-4 mt-2 text-zinc-600 group-hover:text-emerald-400 transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-8 pb-32">
              {messages.map((message, idx) => (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={message.id || `msg-${idx}`}
                  className={cn(
                    "flex gap-4",
                    message.role === 'user' ? "flex-row-reverse" : "flex-row"
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-1",
                    message.role === 'user' ? "bg-zinc-800 text-zinc-400" : "bg-emerald-500/10 text-emerald-400"
                  )}>
                    {message.role === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                  </div>
                  <div className={cn(
                    "max-w-[85%] px-4 py-2 rounded-2xl",
                    message.role === 'user' ? "bg-zinc-800 text-zinc-100" : "bg-transparent"
                  )}>
                    <div className="markdown-body">
              <Markdown
                components={{
                  code({ node, inline, className, children, ...props }: any) {
                    const match = /language-(\w+)/.exec(className || '');
                    return !inline && match ? (
                      <SyntaxHighlighter
                        style={atomDark}
                        language={match[1]}
                        PreTag="div"
                        {...props}
                      >
                        {String(children).replace(/\n$/, '')}
                      </SyntaxHighlighter>
                    ) : (
                      <code className={className} {...props}>
                        {children}
                      </code>
                    );
                  },
                  a({ node, children, href, ...props }: any) {
                    if (href?.startsWith('https://veo-')) {
                      return (
                        <div className="mt-4 rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900">
                          <video src={href} controls className="w-full aspect-video" />
                          <div className="p-3 flex items-center justify-between border-t border-zinc-800">
                            <span className="text-xs text-zinc-500">Generated by Veo 3</span>
                            <a href={href} target="_blank" rel="noreferrer" className="text-xs text-emerald-400 flex items-center gap-1 hover:underline">
                              <ExternalLink className="w-3 h-3" />
                              Download
                            </a>
                          </div>
                        </div>
                      );
                    }
                    return <a href={href} target="_blank" rel="noreferrer" className="text-emerald-400 hover:underline" {...props}>{children}</a>;
                  }
                }}
              >
                {message.content}
              </Markdown>
                    </div>
                  </div>
                </motion.div>
              ))}
              {isLoading && (
                <div className="flex gap-4">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center animate-pulse">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-zinc-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="text-sm">
                        {modelMode === 'video' ? 'Veo is generating your video (this may take a few minutes)...' : 'BLAZZ is processing...'}
                      </span>
                    </div>
                    {modelMode === 'video' && (
                      <div className="text-xs text-zinc-600 italic">
                        Please stay on this page. We'll notify you when it's ready.
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="absolute bottom-0 left-0 right-0 p-4 md:p-8 bg-gradient-to-t from-zinc-950 via-zinc-950 to-transparent">
          <div className="max-w-3xl mx-auto space-y-4">
            {/* Selected Files Preview */}
            <AnimatePresence>
              {selectedFiles.length > 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="flex flex-wrap gap-2 mb-2"
                >
                  {selectedFiles.map((file, idx) => (
                    <div 
                      key={`${file.name}-${idx}`} 
                      className="flex items-center gap-2 bg-zinc-800 border border-zinc-700 px-3 py-1.5 rounded-xl text-xs group"
                    >
                      {file.type.startsWith('image/') ? <ImageIcon className="w-3 h-3 text-emerald-400" /> : <FileText className="w-3 h-3 text-zinc-400" />}
                      <span className="max-w-[120px] truncate">{file.name}</span>
                      <button 
                        onClick={() => removeSelectedFile(idx)}
                        className="p-0.5 hover:bg-zinc-700 rounded-md text-zinc-500 hover:text-red-400 transition-all"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="relative">
              <div className="absolute left-3 bottom-3 flex gap-2">
              <label className="p-2 hover:bg-zinc-800 rounded-xl text-zinc-500 hover:text-emerald-400 transition-all cursor-pointer">
                <Upload className="w-5 h-5" />
                <input type="file" className="hidden" onChange={handleFileUpload} />
              </label>
              <button 
                onClick={startCamera}
                className="p-2 hover:bg-zinc-800 rounded-xl text-zinc-500 hover:text-emerald-400 transition-all"
              >
                <Camera className="w-5 h-5" />
              </button>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask BLAZZ AI anything..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl px-24 py-4 pr-14 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all resize-none min-h-[60px] max-h-48"
              rows={1}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              className="absolute right-3 bottom-3 p-2 bg-emerald-500 text-zinc-950 rounded-xl hover:bg-emerald-400 disabled:opacity-50 disabled:hover:bg-emerald-500 transition-all"
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    </main>

      {/* Camera Modal */}
      <AnimatePresence>
        {isCameraOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          >
            <div className="relative w-full max-w-2xl bg-zinc-900 rounded-3xl overflow-hidden border border-zinc-800">
              <video ref={videoRef} autoPlay playsInline className="w-full aspect-video object-cover" />
              <canvas ref={canvasRef} className="hidden" />
              <div className="absolute bottom-6 left-0 right-0 flex justify-center gap-4">
                <button 
                  onClick={stopCamera}
                  className="p-4 bg-zinc-800 text-zinc-100 rounded-full hover:bg-zinc-700 transition-all"
                >
                  <X className="w-6 h-6" />
                </button>
                <button 
                  onClick={takePhoto}
                  className="p-4 bg-emerald-500 text-zinc-950 rounded-full hover:bg-emerald-400 transition-all shadow-lg shadow-emerald-500/20"
                >
                  <Camera className="w-6 h-6" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
