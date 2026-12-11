import { Link } from 'react-router-dom';
import { Check, CheckCheck, ExternalLink } from 'lucide-react';
import { formatDateTime } from '../../utils/formatters';

function getId(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return value._id || value.id || null;
}

export default function MessageBubble({ message, isOwn }) {
  const senderName = isOwn
    ? 'You'
    : message?.sender?.businessName || message?.sender?.ownerName || 'Trading Partner';

  const relatedRequestId = getId(message?.relatedRequest);
  const relatedInventoryId = getId(message?.relatedInventory);

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[82%] rounded-2xl px-4 py-2.5 shadow-xs sm:max-w-[72%] ${
          isOwn
            ? 'rounded-br-sm bg-slate-900 text-white'
            : 'rounded-bl-sm border border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="mb-1 flex items-center justify-between gap-3">
          <span
            className={`text-xs font-semibold ${
              isOwn ? 'text-emerald-300' : 'text-slate-700'
            }`}
          >
            {senderName}
          </span>
        </div>

        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {message?.content}
        </p>

        {(relatedRequestId || relatedInventoryId) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {relatedRequestId && (
              <Link
                to={`/requests/${relatedRequestId}`}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  isOwn
                    ? 'bg-slate-800 text-emerald-300 hover:bg-slate-700'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                Related Request
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}
            {relatedInventoryId && (
              <Link
                to={`/inventory/${relatedInventoryId}`}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  isOwn
                    ? 'bg-slate-800 text-emerald-300 hover:bg-slate-700'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Related Listing
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        )}

        <div
          className={`mt-1.5 flex items-center justify-end gap-1.5 text-[11px] ${
            isOwn ? 'text-slate-300' : 'text-slate-400'
          }`}
        >
          <span>{formatDateTime(message?.createdAt)}</span>
          {isOwn && (
            <span title={message?.isRead ? 'Read' : 'Sent'}>
              {message?.isRead ? (
                <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Check className="h-3.5 w-3.5 text-slate-300" />
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

