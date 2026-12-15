import React, { useState, useRef, useEffect } from 'react';
import { Message, Attachment } from '../../types';
import { useLanguage } from '../../i18n/LanguageContext';
import { api } from '../../services/api';
import {
  Send,
  Paperclip,
  Mic,
  Smile,
  X,
  Sparkles,
  Loader2,
  GraduationCap,
  MessageSquare,
} from 'lucide-react';

interface MessageComposerProps {
  conversationId: string;
  onSendMessage: (
    content: string,
    type?: 'text' | 'image' | 'file' | 'audio',
    attachments?: Attachment[],
    replyTo?: { id: string; senderName: string; content: string }
  ) => Promise<void>;
  replyToMessage: Message | null;
  onCancelReply: () => void;
  onTyping: (isTyping: boolean) => void;
}

const EMOJI_CATEGORIES = [
  '😀', '😂', '🤣', '😍', '🥰', '😎', '🤔',
  '🥳', '😭', '😡', '🔥', '❤️', '👍', '👏',
  '🎉', '✨', '💯', '🚀', '💡', '🎓', '💻',
  '📚', '🔬', '⚡', '☕', '🌟', '🙌', '🤝',
  '💪', '🎯', '🏆', '👀', '🤙', '✌️', '👌',
];

const HUST_STICKERS = [
  { label: 'Đồ án Bách Khoa 🎓', emoji: '🎓' },
  { label: 'Điểm A+ Mạng máy tính 💯', emoji: '💯' },
  { label: 'Cày code thâu đêm 💻', emoji: '💻' },
  { label: 'Thư viện Tạ Quang Bửu 📚', emoji: '📚' },
  { label: 'Thực hành Lab C9 🔬', emoji: '🔬' },
  { label: 'Bách Khoa Vô Địch 🔥', emoji: '🔥' },
  { label: 'Cà phê Cổng Parabol ☕', emoji: '☕' },
  { label: 'Đội tuyển Robocon HUST 🤖', emoji: '🤖' },
];

const QUICK_TEXTS_VI = [
  'Chào bạn nhé! 👋',
  'Mình vừa gửi tài liệu học phần.',
  'Họp nhóm video call luôn nhé!',
  'Ok, tớ đã nhận được bài tập rồi.',
  'Hẹn gặp ở thư viện Tạ Quang Bửu nha!',
];

const QUICK_TEXTS_EN = [
  'Hello there! 👋',
  'I have just sent the study materials.',
  'Let us hop on a video call!',
  'Got it, thanks for sharing!',
  'See you at Ta Quang Buu library!',
];

export const MessageComposer: React.FC<MessageComposerProps> = ({
  conversationId,
  onSendMessage,
  replyToMessage,
  onCancelReply,
  onTyping,
}) => {
  const { t, language } = useLanguage();
  const [content, setContent] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<'emoji' | 'stickers' | 'quick'>('emoji');
  const [isUploading, setIsUploading] = useState(false);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<any>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(typingTimeoutRef.current), []);

  // Stop recording & close picker when conversation changes
  useEffect(() => {
    if (isRecording) {
      cancelRecording();
    }
    setShowEmojiPicker(false);
  }, [conversationId]);

  // Click outside to close emoji picker
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowEmojiPicker(false);
      }
    };
    if (showEmojiPicker) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showEmojiPicker]);

  const lastTypingEmitRef = useRef<number>(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);

    const now = Date.now();
    clearTimeout(typingTimeoutRef.current);
    if (!val.trim()) {
      lastTypingEmitRef.current = 0;
      onTyping(false);
      return;
    }
    if (now - lastTypingEmitRef.current > 1200) {
      lastTypingEmitRef.current = now;
      onTyping(true);
    }

    typingTimeoutRef.current = setTimeout(() => {
      onTyping(false);
    }, 2000);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleSend = async () => {
    const trimmed = content.trim();
    if (!trimmed) return;

    const replyData = replyToMessage
      ? {
          id: replyToMessage.id,
          senderName: replyToMessage.senderName,
          content: replyToMessage.content,
        }
      : undefined;

    // Instantly clear content and retain focus for continuous fast messaging
    setContent('');
    onCancelReply();
    lastTypingEmitRef.current = 0;
    onTyping(false);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    try {
      await onSendMessage(trimmed, 'text', undefined, replyData);
    } catch {
      setContent((draft) => draft || trimmed);
    }
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadError('');
    setIsUploading(true);
    try {
      const file = files[0];
      const attachment = await api.uploadFile(file);
      const isImg = attachment.type === 'image';

      await onSendMessage(
        isImg ? '' : file.name,
        isImg ? 'image' : 'file',
        [attachment],
        replyToMessage
          ? {
              id: replyToMessage.id,
              senderName: replyToMessage.senderName,
              content: replyToMessage.content,
            }
          : undefined
      );
      onCancelReply();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.warn('[Microphone permission]', err);
      alert(t('grantPermissionHint'));
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
    }
    clearInterval(recordTimerRef.current);
    setIsRecording(false);
    setRecordingSeconds(0);
    audioChunksRef.current = [];
  };

  const finishRecording = async () => {
    if (!mediaRecorderRef.current || !isRecording) return;

    mediaRecorderRef.current.onstop = async () => {
      clearInterval(recordTimerRef.current);
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      mediaRecorderRef.current?.stream.getTracks().forEach((track) => track.stop());

      setIsRecording(false);
      setRecordingSeconds(0);

      try {
        setIsUploading(true);
        const attachment = await api.uploadFile(audioBlob, `voice-${Date.now()}.webm`);
        await onSendMessage(
          '',
          'audio',
          [attachment],
          replyToMessage
            ? {
                id: replyToMessage.id,
                senderName: replyToMessage.senderName,
                content: replyToMessage.content,
              }
            : undefined
        );
        onCancelReply();
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsUploading(false);
      }
    };

    mediaRecorderRef.current.stop();
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const quickTexts = language === 'en' ? QUICK_TEXTS_EN : QUICK_TEXTS_VI;

  return (
    <div className="bg-white border-t border-[#E6E8ED] p-3 select-none relative">
      {uploadError && <p role="alert" className="px-3 py-1 text-xs text-red-700">{uploadError}</p>}
      {/* Reply Banner */}
      {replyToMessage && (
        <div className="flex items-center justify-between bg-[#FFF0F1] border-l-4 border-[#B5121B] px-3 py-1.5 rounded-lg mb-2 text-xs">
          <div className="truncate">
            <span className="font-semibold text-[#B5121B] mr-2">
              {t('replyingTo')} {replyToMessage.senderName}:
            </span>
            <span className="text-[#667085] truncate">{replyToMessage.content}</span>
          </div>
          <button
            onClick={onCancelReply}
            className="text-[#667085] hover:text-[#B5121B] p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Voice Recording Active Bar */}
      {isRecording ? (
        <div className="flex items-center justify-between bg-[#FFF0F1] border border-[#B5121B]/30 rounded-2xl px-4 py-2.5 animate-pulse">
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-[#D72638] animate-ping" />
            <span className="text-xs font-semibold text-[#B5121B]">
              {t('recordingAudio')}
            </span>
            <span className="text-xs font-mono font-bold text-[#18202B]">
              {formatTimer(recordingSeconds)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={cancelRecording}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white text-[#667085] hover:text-[#D72638] border border-[#E6E8ED] transition-colors"
            >
              {t('recordingCancel')}
            </button>
            <button
              onClick={finishRecording}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#B5121B] text-white hover:bg-[#8F0D16] shadow-xs transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t('recordingSend')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-end gap-2">
          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.zip,.rar"
          />

          {/* Action buttons: Attach & Emoji */}
          <div className="flex items-center gap-1 mb-1">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              title={t('attachFile')}
              className="p-2 rounded-xl text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1] transition-all"
            >
              {isUploading ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#B5121B]" />
              ) : (
                <Paperclip className="w-5 h-5" />
              )}
            </button>

            {/* Redesigned Fixed-Width Sticker & Emoji Popover */}
            <div className="relative" ref={pickerRef}>
              <button
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                title={t('emojiPicker')}
                className={`p-2 rounded-xl transition-all ${
                  showEmojiPicker
                    ? 'text-[#B5121B] bg-[#FFF0F1]'
                    : 'text-[#667085] hover:text-[#B5121B] hover:bg-[#FFF0F1]'
                }`}
              >
                <Smile className="w-5 h-5" />
              </button>

              {/* Robust Popover with generous width and no squeezing */}
              {showEmojiPicker && (
                <div className="absolute bottom-full mb-3 left-0 sm:left-auto w-80 sm:w-92 max-w-[calc(100vw-2rem)] bg-white border border-[#E6E8ED] rounded-3xl shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95">
                  {/* Top Tabs */}
                  <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] rounded-xl text-xs font-semibold mb-3">
                    <button
                      type="button"
                      onClick={() => setPickerTab('emoji')}
                      className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all ${
                        pickerTab === 'emoji'
                          ? 'bg-white text-[#B5121B] shadow-xs'
                          : 'text-[#667085] hover:text-[#18202B]'
                      }`}
                    >
                      <Smile className="w-3.5 h-3.5" />
                      <span>{t('emojiTab')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickerTab('stickers')}
                      className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all ${
                        pickerTab === 'stickers'
                          ? 'bg-white text-[#B5121B] shadow-xs'
                          : 'text-[#667085] hover:text-[#18202B]'
                      }`}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>{t('stickersTab')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickerTab('quick')}
                      className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all ${
                        pickerTab === 'quick'
                          ? 'bg-white text-[#B5121B] shadow-xs'
                          : 'text-[#667085] hover:text-[#18202B]'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{t('quickTextsTab')}</span>
                    </button>
                  </div>

                  {/* Tab 1: Emoji Grid */}
                  {pickerTab === 'emoji' && (
                    <div className="grid grid-cols-7 gap-1 max-h-56 overflow-y-auto p-1">
                      {EMOJI_CATEGORIES.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setContent((prev) => prev + emoji);
                          }}
                          className="w-9 h-9 flex items-center justify-center text-xl rounded-xl hover:bg-[#FFF0F1] hover:scale-115 transition-transform"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Tab 2: HUST Stickers */}
                  {pickerTab === 'stickers' && (
                    <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1">
                      {HUST_STICKERS.map((sticker) => (
                        <button
                          key={sticker.label}
                          type="button"
                          onClick={() => {
                            void onSendMessage(sticker.label, 'text').catch(console.error);
                            setShowEmojiPicker(false);
                          }}
                          className="flex items-center gap-2 p-2 rounded-xl text-left bg-[#F7F8FA] hover:bg-[#FFF0F1] hover:border-[#B5121B]/40 border border-[#E6E8ED] transition-all group"
                        >
                          <span className="text-xl group-hover:scale-115 transition-transform">
                            {sticker.emoji}
                          </span>
                          <span className="text-[11px] font-semibold text-[#18202B] group-hover:text-[#B5121B] leading-tight">
                            {sticker.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Tab 3: Quick Texts */}
                  {pickerTab === 'quick' && (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto p-1">
                      {quickTexts.map((text) => (
                        <button
                          key={text}
                          type="button"
                          onClick={() => {
                            void onSendMessage(text, 'text').catch(console.error);
                            setShowEmojiPicker(false);
                          }}
                          className="w-full text-left p-2 rounded-xl text-xs bg-[#F7F8FA] hover:bg-[#FFF0F1] hover:text-[#B5121B] border border-[#E6E8ED] transition-all"
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Footer close hint */}
                  <div className="mt-2 pt-2 border-t border-[#E6E8ED] flex justify-between items-center text-[10px] text-[#667085]">
                    <span>Bách Khoa Emoji & Stickers</span>
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(false)}
                      className="text-[#B5121B] hover:underline font-semibold"
                    >
                      {t('close')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Text Area */}
          <div className="flex-1 bg-[#F7F8FA] border border-[#E6E8ED] focus-within:border-[#B5121B] focus-within:bg-white rounded-2xl px-3 py-2 transition-all">
            <textarea
              ref={textareaRef}
              rows={1}
              value={content}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={t('inputPlaceholder')}
              className="w-full text-xs text-[#18202B] placeholder:text-[#667085] bg-transparent resize-none focus:outline-none max-h-28 overflow-y-auto"
            />
          </div>

          {/* Voice Record / Send Button */}
          <div className="mb-0.5">
            {content.trim().length > 0 ? (
              <button
                type="button"
                onClick={handleSend}
                className="w-10 h-10 rounded-2xl bg-gradient-to-r from-[#D72638] to-[#B5121B] text-white flex items-center justify-center shadow-md shadow-[#B5121B]/30 hover:scale-105 active:scale-95 transition-all"
              >
                <Send className="w-4 h-4 ml-0.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                title={t('recordingAudio')}
                className="w-10 h-10 rounded-2xl bg-[#F1F3F6] text-[#667085] hover:bg-[#FFF0F1] hover:text-[#B5121B] flex items-center justify-center transition-all"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
