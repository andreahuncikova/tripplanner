// Line icons from the mockups (24×24, drawn with the current text colour).
const base = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
} as const

export const PlanIcon = () => <svg {...base}><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" /></svg>
export const StaysIcon = () => <svg {...base}><path d="M3 21V10l9-6 9 6v11" /><path d="M9 21v-6h6v6" /></svg>
export const ItineraryIcon = () => <svg {...base}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
export const LockIcon = () => <svg {...base} width={14} height={14}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
export const LogOutIcon = () => <svg {...base} width={18} height={18}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></svg>
export const TicketIcon = () => <svg {...base} width={18} height={18}><path d="M3 9a3 3 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a3 3 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z" /><path d="M14 5v14" strokeDasharray="2 2.5" /></svg>
// A plane, for the Transport tab
export const TransportIcon = () => <svg {...base}><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" /></svg>
export const BudgetIcon = () => <svg {...base}><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></svg>
export const ChatIcon = () => <svg {...base}><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z" /></svg>
export const BackIcon = () => <svg {...base} width={24} height={24}><path d="M15 18l-6-6 6-6" /></svg>
export const MoreIcon = () => <svg {...base}><circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" /></svg>
export const AllTripsIcon = () => <svg {...base} width={18} height={18}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
export const PlusIcon = () => <svg {...base} width={16} height={16} strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>
export const PinIcon = () => <svg {...base} width={14} height={14}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
export const EditIcon = () => <svg {...base} width={16} height={16}><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg>
export const InviteIcon = () => <svg {...base} width={16} height={16}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" /></svg>
export const PanelIcon = () => <svg {...base} width={18} height={18}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9.5 4v16" /></svg>
export const CloseIcon = () => <svg {...base} width={20} height={20}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const ChevronDownIcon = () => <svg {...base} width={24} height={24} strokeWidth={2.2}><path d="M6 9l6 6 6-6" /></svg>
export const SendIcon = () => <svg {...base} width={20} height={20}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
export const AttachIcon = () => <svg {...base} width={20} height={20}><path d="M20.5 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9" /></svg>
export const FileIcon = () => <svg {...base} width={20} height={20}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></svg>
// The logo: a speech bubble holding a map pin, planning a trip together (also public/logo.svg and the app icons).
// light: a white bubble with a blue pin, for dark backgrounds such as the landing photo.
export const Logo = ({ light, size = 32 }: { light?: boolean; size?: number }) => {
  const bubble = light ? '#fff' : '#485978'
  const pin = light ? '#485978' : '#fff'
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M4 9a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6h-8l-6 5v-5.3A6 6 0 0 1 4 18z" fill={bubble} />
      <path d="M16 20s-5-4.3-5-8.1a5 5 0 0 1 10 0c0 3.8-5 8.1-5 8.1z" fill={pin} />
      <circle cx="16" cy="11.9" r="1.9" fill={bubble} />
    </svg>
  )
}
// filled: the message is in the chat's Saved list
export const BookmarkIcon = ({ filled }: { filled?: boolean }) => <svg {...base} width={16} height={16} fill={filled ? 'currentColor' : 'none'}><path d="M6 4h12v17l-6-4-6 4z" /></svg>
export const LinkIcon = () => <svg {...base} width={20} height={20}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>
