import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Send, 
  Plus, 
  Trash2, 
  Image as ImageIcon, 
  FileText, 
  Search, 
  Download, 
  Video, 
  Cpu, 
  User,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Loader2,
  Share2,
  Check,
  Flame,
  Globe
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

// AI Service
import { chatWithAbhi, ChatMessage, generateImage, generateVideo } from './services/geminiService';

/**
 * Utility for Tailwind class merging
 */
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [useSearch] = useState(true);
  const [isGhostMode, setIsGhostMode] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<{name: string, data: string, type: string}[]>([]);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setIsShared(true);
    setTimeout(() => setIsShared(false), 2000);
  };

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!input.trim() && attachedFiles.length === 0) return;

    const userMessage: ChatMessage = {
      role: 'user',
      parts: [
        { text: input },
        ...attachedFiles.map(f => ({
          inlineData: { data: f.data.split(',')[1], mimeType: f.type }
        }))
      ]
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setAttachedFiles([]);
    setIsTyping(true);

    try {
      const responseStream = chatWithAbhi([...messages, userMessage], useSearch, isGhostMode);
      let fullResponse = "";
      
      // Temporary model message to show streaming
      const modelMessage: ChatMessage = { role: 'model', parts: [{ text: "" }] };
      setMessages(prev => [...prev, modelMessage]);

      for await (const chunk of responseStream) {
        fullResponse += chunk;
        setMessages(prev => {
          const last = prev[prev.length - 1];
          if (last.role === 'model') {
            return [...prev.slice(0, -1), { role: 'model', parts: [{ text: fullResponse }] }];
          }
          return prev;
        });
      }

      // Check for Generation Tags
      if (fullResponse.includes('[GENERATE_IMAGE:')) {
        const prompt = fullResponse.match(/\[GENERATE_IMAGE: (.*?)\]/)?.[1];
        if (prompt) {
          try {
            const imageUrl = await generateImage(prompt);
            if (imageUrl) {
              setMessages(prev => [...prev, { role: 'model', parts: [{ text: `Generated image for: ${prompt}` }], type: 'image', imageUrl }]);
            }
          } catch (e: any) {
            if (e.message === "IMAGE_403") {
              setMessages(prev => [...prev, { role: 'model', parts: [{ text: `⚠️ **Image Generation Permission Error**: My current settings don't allow image generation with 'gemini-2.5-flash-image'.` }] }]);
            }
          }
        }
      }

      if (fullResponse.includes('[GENERATE_VIDEO:')) {
        const prompt = fullResponse.match(/\[GENERATE_VIDEO: (.*?)\]/)?.[1];
        if (prompt) {
          try {
            const videoUrl = await generateVideo(prompt);
            if (videoUrl) {
              setMessages(prev => [...prev, { role: 'model', parts: [{ text: `Generated video for: ${prompt}` }], type: 'video', videoUrl }]);
            }
          } catch (e: any) {
            if (e.message === "VIDEO_403") {
              const errorMessage = "⚠️ **Video Generation Permission Denied**: It looks like your API key doesn't have 'Video generation' enabled. To fix this, go to the **Google AI Studio Secrets panel**, find your GEMINI_API_KEY, and ensure the 'Video Generation' and 'Image Generation' capabilities are enabled for it.";
              setMessages(prev => [...prev, { role: 'model', parts: [{ text: errorMessage }] }]);
            }
          }
        }
      }

    } catch (error) {
      console.error("Chat Flow Error:", error);
    } finally {
      setIsTyping(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (rev) => {
        setAttachedFiles(prev => [...prev, {
          name: file.name,
          data: rev.target?.result as string,
          type: file.type
        }]);
      };
      reader.readAsDataURL(file);
    });
  };

  const clearChat = () => setMessages([]);

  const exportPDF = async () => {
    const chatContainer = document.getElementById('chat-history');
    if (!chatContainer) return;
    
    const doc = new jsPDF('p', 'mm', 'a4');
    const canvas = await html2canvas(chatContainer, { scale: 2 });
    const imgData = canvas.toDataURL('image/png');
    const imgProps = doc.getImageProperties(imgData);
    const pdfWidth = doc.internal.pageSize.getWidth();
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
    
    doc.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    doc.save(`AbhiAI_Chat_${new Date().getTime()}.pdf`);
  };

  return (
    <div className="flex h-screen w-full bg-[#FBF9F6]">
      {/* Sidebar */}
      <motion.aside 
        initial={{ x: -20, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        className="hidden md:flex w-64 flex-col bg-[#F3F0EB] border-r border-[#E5E2DC] p-4"
      >
        <div className="flex items-center gap-3 mb-8 px-2">
          <div className="w-8 h-8 bg-amber-600 rounded-lg flex items-center justify-center text-white font-bold">A</div>
          <h1 className="font-serif text-xl font-bold tracking-tight">Abhi AI</h1>
        </div>

        <button 
          onClick={clearChat}
          className="flex items-center gap-2 w-full p-3 rounded-xl bg-white border border-[#E5E2DC] hover:border-amber-400 transition-colors text-sm font-medium shadow-sm mb-4"
        >
          <Plus size={16} /> New Chat
        </button>

        <div className="flex-1 overflow-y-auto space-y-1">
          <p className="text-[10px] uppercase font-bold tracking-widest text-amber-900/40 px-2 mb-2 mt-4">Capabilities</p>
          {[
            { icon: <ImageIcon size={14} />, label: "Image Gen" },
            { icon: <Video size={14} />, label: "Video Gen" },
            { icon: <FileText size={14} />, label: "PDF Insight" },
          ].map((cap, i) => (
            <div key={i} className="flex items-center gap-2 px-3 py-2 text-sm text-amber-900/60 hover:bg-amber-100/50 rounded-lg cursor-default">
              {cap.icon}
              {cap.label}
            </div>
          ))}
        </div>

        <div className="mt-auto pt-4 border-t border-[#E5E2DC]">
           <button 
            onClick={exportPDF}
            className="flex items-center gap-2 w-full p-2 text-sm text-gray-500 hover:text-amber-600 transition-colors"
          >
            <Download size={16} /> Export to PDF
          </button>
        </div>
      </motion.aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Header */}
        <header className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DC] bg-white/50 backdrop-blur-md sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <div className="md:hidden w-8 h-8 bg-amber-600 rounded-lg flex items-center justify-center text-white font-bold">A</div>
            <div>
              <h2 className="font-serif font-bold text-gray-900">Abhi Assistant</h2>
              <p className="text-xs text-gray-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span> Offline reasoning active
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
             <button 
              onClick={handleShare}
              className="p-2 rounded-full bg-white text-gray-500 hover:bg-gray-100 transition-all shadow-sm flex items-center gap-2"
              title="Share Web Link"
            >
              {isShared ? <Check size={18} className="text-green-500" /> : <Share2 size={18} />}
              {isShared && <span className="text-xs font-bold text-green-500">Copied!</span>}
            </button>
             <button 
              onClick={() => setIsGhostMode(!isGhostMode)}
              className={cn(
                "p-2 rounded-full transition-all shadow-sm",
                isGhostMode ? "bg-red-600 text-white animate-pulse" : "bg-white text-gray-500 hover:bg-gray-100"
              )}
              title="Toggle Ghost Mode (Unfiltered)"
            >
              <Flame size={18} />
            </button>
            <button className="md:hidden p-2 text-gray-500" onClick={clearChat}>
              <Trash2 size={18} />
            </button>
          </div>
        </header>

        {/* Messages */}
        <div 
          id="chat-history"
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-4 md:px-0 py-8 scroll-smooth"
        >
          <div className="max-w-2xl mx-auto space-y-8">
            <AnimatePresence>
              {messages.length === 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-center py-20"
                >
                   <Sparkles className="mx-auto mb-4 text-amber-600" size={48} />
                   <h3 className="font-serif text-3xl font-bold mb-2">How can I help you today?</h3>
                   <p className="text-gray-500 max-w-sm mx-auto">I'm Abhi, your advanced AI assistant. Try asking me to generate an image or analyze a PDF.</p>
                   
                   <div className="grid grid-cols-2 gap-3 mt-12 max-w-lg mx-auto">
                      {[
                        "Search for latest AI news",
                        "Generate a 3D robot image",
                        "Find images of black holes",
                        "Write a professional email"
                      ].map((prompt, i) => (
                        <button 
                          key={i}
                          onClick={() => setInput(prompt)}
                          className="p-4 text-left text-sm font-medium bg-white border border-[#E5E2DC] rounded-2xl hover:border-amber-400 transition-colors shadow-sm group"
                        >
                          {prompt}
                          <ChevronRight className="inline ml-1 opacity-0 group-hover:opacity-100 transition-opacity" size={14} />
                        </button>
                      ))}
                   </div>
                </motion.div>
              )}

              {messages.map((msg, idx) => (
                <motion.div 
                  key={idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "flex gap-4 p-6 rounded-3xl",
                    msg.role === 'user' ? "bg-white border border-[#E5E2DC]" : ""
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                    msg.role === 'user' ? "bg-gray-100 text-gray-500" : "bg-amber-600 text-white"
                  )}>
                    {msg.role === 'user' ? <User size={18} /> : <Cpu size={18} />}
                  </div>
                  <div className="flex-1 space-y-4 overflow-hidden">
                    <div className="markdown-body prose prose-slate max-w-none prose-orange">
                      <ReactMarkdown>
                        {msg.parts[0]?.text || ""}
                      </ReactMarkdown>
                    </div>

                    {/* Multimedia Output */}
                    {msg.imageUrl && (
                      <motion.div 
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="rounded-2xl overflow-hidden border border-gray-200 mt-4 shadow-lg group relative"
                      >
                        <img src={msg.imageUrl} alt="Generated" className="w-full h-auto" />
                        <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                          <a href={msg.imageUrl} download="AbhiAI_Image.png" className="p-2 bg-black/50 backdrop-blur-md rounded-full text-white">
                            <Download size={20} />
                          </a>
                        </div>
                      </motion.div>
                    )}

                    {msg.videoUrl && (
                      <motion.div 
                         initial={{ scale: 0.9, opacity: 0 }}
                         animate={{ scale: 1, opacity: 1 }}
                         className="rounded-2xl overflow-hidden border border-gray-200 mt-4 shadow-lg"
                      >
                        <video src={msg.videoUrl} controls className="w-full h-auto" />
                      </motion.div>
                    )}

                    {/* File Displays for User messages */}
                    {msg.role === 'user' && msg.parts.length > 1 && (
                      <div className="flex flex-wrap gap-2 mt-4">
                        {msg.parts.slice(1).map((part, i) => (
                          <div key={i} className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-full text-xs text-gray-600">
                             <FileText size={14} /> 
                             {/* Note: Mime type display or generic label */}
                             <span>Attachment {i + 1}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            
            {isTyping && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex gap-4 p-6"
              >
                <div className="w-8 h-8 bg-amber-600 rounded-lg flex items-center justify-center text-white shrink-0">
                  <Loader2 size={18} className="animate-spin" />
                </div>
                <div className="flex flex-col gap-1 pt-2">
                  <div className="text-gray-400 italic text-sm animate-pulse">Abhi is thinking...</div>
                  {useSearch && (
                    <div className="flex items-center gap-1.5 text-[10px] text-blue-600 font-bold uppercase tracking-wider animate-pulse transition-all">
                      <Globe size={12} />
                      <span>Searching Google...</span>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* Input Bar */}
        <div className="p-4 md:p-8 bg-gradient-to-t from-[#FBF9F6] via-[#FBF9F6] to-transparent">
          <div className="max-w-2xl mx-auto">
            {attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {attachedFiles.map((f, i) => (
                  <motion.div 
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    key={i} 
                    className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-full text-xs text-amber-700"
                  >
                    <span className="truncate max-w-[120px] font-medium">{f.name}</span>
                    <button onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))}>
                      <Plus size={14} className="rotate-45" />
                    </button>
                  </motion.div>
                ))}
              </div>
            )}
            
            <div className="relative group shadow-2xl rounded-3xl">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask Abhi anything..."
                className="w-full bg-white border-2 border-[#E5E2DC] rounded-3xl py-5 pl-5 pr-32 focus:outline-none focus:border-amber-400 transition-all resize-none min-h-[64px] max-h-64 h-auto shadow-sm text-gray-800"
                rows={1}
              />
              
              <div className="absolute right-3 bottom-3 flex items-center gap-2">
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-full transition-colors"
                >
                  <Plus size={20} />
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileChange} 
                  multiple 
                  className="hidden" 
                  accept="image/*,application/pdf"
                />
                <button 
                  onClick={handleSend}
                  disabled={!input.trim() && attachedFiles.length === 0}
                  className="p-2.5 bg-amber-600 text-white rounded-full hover:bg-amber-700 transition-all shadow-md disabled:opacity-50 disabled:hover:bg-amber-600"
                >
                  <Send size={20} />
                </button>
              </div>
            </div>
            <p className="text-center text-[10px] text-gray-400 mt-4 font-medium tracking-tight">
              Abhi AI can provide inaccurate information. Powered by Google Search for real-time news and images.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
