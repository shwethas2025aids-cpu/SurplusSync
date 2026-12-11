import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Bot,
  Eraser,
  Info,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { askPlatformAssistant, normalizeAIError } from '../services/aiService';
import {
  AI_MAX_PROMPT_LENGTH,
  assistantQuestionSchema,
} from '../validation/aiSchemas';
import { formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';

const SUGGESTED_PROMPTS = [
  'What product details help surplus buyers trust and request my batch faster?',
  'How do independent multi-seller requests and split fulfillment work on SurplusSync?',
  'What happens to reserved inventory if a buyer does not confirm before reservation expiry?',
  'What should sellers verify before marking a confirmed order Ready for Pickup?',
];

export default function AIAssistant() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorInfo, setErrorInfo] = useState(null);
  const [lastFailedPayload, setLastFailedPayload] = useState(null);
  const [showContext, setShowContext] = useState(false);

  const sendingRef = useRef(false);
  const bottomRef = useRef(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(assistantQuestionSchema),
    defaultValues: {
      question: '',
      context: '',
    },
  });

  const questionValue = watch('question') || '';
  const contextValue = watch('context') || '';

  async function submitPrompt({ question, context = '' }) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSubmitting(true);
    setErrorInfo(null);
    setLastFailedPayload(null);

    const trimmedQuestion = question.trim();
    const trimmedContext = context.trim();

    const userEntry = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: 'user',
      content: trimmedQuestion,
      context: trimmedContext,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userEntry]);

    try {
      const response = await askPlatformAssistant({
        question: trimmedQuestion,
        context: trimmedContext,
      });
      const data = response?.data || {};

      const assistantEntry = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        content: data.answer,
        model: data.model || '',
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantEntry]);
      reset({ question: '', context: trimmedContext });
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } catch (err) {
      const normalized = normalizeAIError(err);
      setErrorInfo(normalized);
      setLastFailedPayload({
        question: trimmedQuestion,
        context: trimmedContext,
      });
      toast.error(normalized.message);
    } finally {
      sendingRef.current = false;
      setSubmitting(false);
    }
  }

  function onFormSubmit(values) {
    submitPrompt(values);
  }

  function handleRetry() {
    if (!lastFailedPayload || submitting) return;
    submitPrompt(lastFailedPayload);
  }

  function handleClearConversation() {
    if (submitting) return;
    setMessages([]);
    setErrorInfo(null);
    setLastFailedPayload(null);
  }

  function handlePickPrompt(promptText) {
    setValue('question', promptText, { shouldValidate: true });
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Optional Advisory Tool"
          title="SurplusSync AI Assistant"
          subtitle="Ask questions about surplus listing clarity, procurement requirements, negotiations, and fulfillment workflows."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={messages.length === 0 || submitting}
              onClick={handleClearConversation}
            >
              <Eraser className="h-4 w-4" aria-hidden="true" />
              <span>Clear Conversation</span>
            </Button>
          }
        />

        {/* Scope & Privacy Notice */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-900" aria-hidden="true" />
            <div>
              <p className="font-semibold text-navy-900">Session-Only Advisory Assistant</p>
              <p className="mt-0.5">
                Messages shown here apply only to your current browser session and are not stored
                as saved chat history. Matching scores remain 100% deterministic and rule-based.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 shadow-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Safe Advisory Boundary</p>
              <p className="mt-0.5">
                This assistant cannot edit your inventory, requirements, prices, or orders. Never
                paste passwords, personal IDs, or private credentials into prompts.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Chat Panel */}
          <div className="lg:col-span-8">
            <div className="flex h-[580px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-emerald-400">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-navy-900">
                      Marketplace Guidance Session
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Signed in as {user?.businessName || user?.ownerName || 'Business User'}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                  Max {AI_MAX_PROMPT_LENGTH} chars/prompt
                </span>
              </div>

              {/* Conversation Body */}
              <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4 space-y-4">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                    <Bot className="h-10 w-10 text-emerald-600" aria-hidden="true" />
                    <h3 className="mt-3 text-base font-semibold text-navy-900">
                      How can I assist your B2B surplus workflow?
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-slate-500">
                      Ask about structuring product specifications, pickup coordination, multi-seller
                      procurement, or pick one of the suggested SurplusSync prompts.
                    </p>
                  </div>
                ) : (
                  messages.map((item) => {
                    const isUser = item.role === 'user';
                    return (
                      <div
                        key={item.id}
                        className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isUser && (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                            <Bot className="h-4 w-4" aria-hidden="true" />
                          </div>
                        )}
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm shadow-xs ${
                            isUser
                              ? 'rounded-br-sm bg-navy-900 text-white'
                              : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {item.content}
                          </p>
                          {item.context && isUser ? (
                            <p className="mt-2 border-t border-slate-700 pt-1.5 text-[11px] text-slate-300">
                              Context: {item.context}
                            </p>
                          ) : null}
                          <div
                            className={`mt-2 flex items-center justify-between gap-3 text-[11px] ${
                              isUser ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            <span>{formatDateTime(item.createdAt)}</span>
                            {item.model && !isUser ? (
                              <span className="font-mono">{item.model}</span>
                            ) : null}
                          </div>
                        </div>
                        {isUser && (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                            <UserIcon className="h-4 w-4" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {submitting && (
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
                      <LoadingSpinner size="sm" label="Generating advisory answer..." />
                    </div>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>

              {/* Service Error & Retry Bar */}
              {errorInfo && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                      aria-hidden="true"
                    />
                    <span>{errorInfo.message}</span>
                  </div>
                  {lastFailedPayload && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={submitting}
                      onClick={handleRetry}
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry</span>
                    </Button>
                  )}
                </div>
              )}

              {/* Prompt Form */}
              <form
                onSubmit={handleSubmit(onFormSubmit)}
                noValidate
                className="space-y-2 border-t border-slate-200 bg-white p-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setShowContext((v) => !v)}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    {showContext ? 'Hide optional topic context' : '+ Add non-sensitive topic context'}
                  </button>
                  <span
                    className={
                      questionValue.length > AI_MAX_PROMPT_LENGTH
                        ? 'font-semibold text-rose-600'
                        : 'text-slate-400'
                    }
                  >
                    {questionValue.length} / {AI_MAX_PROMPT_LENGTH}
                  </span>
                </div>

                {showContext && (
                  <div>
                    <input
                      type="text"
                      placeholder="Optional non-confidential background (e.g., 'Selling 200 steel drums in Pune')"
                      disabled={submitting}
                      {...register('context')}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                    />
                    <div className="mt-1 flex justify-between text-[11px]">
                      <span className="text-rose-600">{errors.context?.message || ''}</span>
                      <span className="text-slate-400">
                        {contextValue.length} / {AI_MAX_PROMPT_LENGTH}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <textarea
                      rows={2}
                      placeholder="Ask a SurplusSync question (min 3, max 2000 characters)..."
                      disabled={submitting}
                      {...register('question')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSubmit(onFormSubmit)();
                        }
                      }}
                      className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100"
                    />
                    {errors.question?.message ? (
                      <p className="mt-1 text-xs text-rose-600">{errors.question.message}</p>
                    ) : null}
                  </div>
                  <Button
                    type="submit"
                    variant="accent"
                    loading={submitting}
                    disabled={submitting}
                    className="shrink-0"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Ask AI</span>
                  </Button>
                </div>
              </form>
            </div>
          </div>

          {/* Suggested Prompts Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <Card
              title="Suggested Questions"
              subtitle="Click any prompt below to populate your question box before sending."
            >
              <div className="space-y-2.5">
                {SUGGESTED_PROMPTS.map((promptText, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={submitting}
                    onClick={() => handlePickPrompt(promptText)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-navy-900 disabled:opacity-50"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            </Card>

            <Card
              title="Built-In Form AI Helpers"
              subtitle="Where else optional AI workflows are integrated:"
            >
              <ul className="space-y-2 text-xs text-slate-600">
                <li>
                  <strong className="text-navy-900">Sellers:</strong> Use Description
                  Improvement, Category Suggestions, and Listing Advice directly inside{' '}
                  <span className="font-medium">Add / Edit Inventory</span>, plus Listing
                  Quick Summaries on listing details.
                </li>
                <li>
                  <strong className="text-navy-900">Buyers:</strong> Use Requirement Clarity
                  Summarization inside <span className="font-medium">Create / Edit Requirement</span>{' '}
                  and Requirement Details.
                </li>
              </ul>
            </Card>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

