import React from 'react'

function Icon({ children, size = 24, strokeWidth = 1.8, ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{children}</svg>
}
export const ArrowDown = p => <Icon {...p}><path d="M12 5v14M19 12l-7 7-7-7"/></Icon>
export const ArrowLeft = p => <Icon {...p}><path d="M19 12H5m7 7-7-7 7-7"/></Icon>
export const ArrowRight = p => <Icon {...p}><path d="M5 12h14m-7-7 7 7-7 7"/></Icon>
export const ArrowUpRight = p => <Icon {...p}><path d="M7 17 17 7M7 7h10v10"/></Icon>
export const Asterisk = p => <Icon {...p}><path d="M12 3v18M3 12h18M5.64 5.64l12.72 12.72M18.36 5.64 5.64 18.36"/></Icon>
export const Check = p => <Icon {...p}><path d="m5 12 4 4L19 6"/></Icon>
export const ChevronDown = p => <Icon {...p}><path d="m6 9 6 6 6-6"/></Icon>
export const CircleHelp = p => <Icon {...p}><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01"/></Icon>
export const Menu = p => <Icon {...p}><path d="M4 7h16M4 12h16M4 17h16"/></Icon>
export const LockKeyhole = p => <Icon {...p}><rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><circle cx="12" cy="16" r="1"/><path d="M12 17v2"/></Icon>
export const Mail = p => <Icon {...p}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></Icon>
export const Mic = p => <Icon {...p}><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/></Icon>
export const Package = p => <Icon {...p}><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></Icon>
export const Phone = p => <Icon {...p}><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11.2 19a19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 1.7L7.1 10a16 16 0 0 0 6 6l1.6-1.9a2 2 0 0 1 1.7-.6l3 .5a2 2 0 0 1 1.6 1.9Z"/></Icon>
export const WhatsApp = ({ size = 24, ...props }) => <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" {...props}><path fill="#25D366" d="M16 1.5A14.3 14.3 0 0 0 3.7 23.1L2 30l7.1-1.8A14.3 14.3 0 1 0 16 1.5Z"/><path fill="#fff" d="M23.1 19.5c-.3-.2-2.1-1-2.4-1.1-.3-.1-.6-.2-.8.2-.2.3-.9 1.1-1.1 1.3-.2.2-.4.3-.7.1-.3-.2-1.4-.5-2.7-1.7-1-.9-1.7-2-1.9-2.3-.2-.3 0-.5.2-.7l.6-.7c.2-.2.2-.4.3-.6.1-.2 0-.4 0-.6-.1-.2-.8-2-1.1-2.7-.3-.7-.6-.6-.8-.6h-.7c-.2 0-.6.1-.9.4-.3.3-1.2 1.2-1.2 2.9s1.3 3.3 1.5 3.6c.2.2 2.4 3.7 5.8 5.2.8.4 1.5.6 2 .7.8.3 1.6.2 2.2.1.7-.1 2.1-.9 2.4-1.7.3-.8.3-1.5.2-1.7-.1-.1-.3-.2-.6-.4Z"/></svg>
export const Pencil = p => <Icon {...p}><path d="m16 4 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/><path d="m14 6 4 4"/></Icon>
export const Plus = p => <Icon {...p}><path d="M12 5v14M5 12h14"/></Icon>
export const Paperclip = p => <Icon {...p}><path d="m8 12.5 6.8-6.8a3 3 0 0 1 4.2 4.2l-8.5 8.5a5 5 0 0 1-7.1-7.1l8.5-8.5"/><path d="m6.2 15.3 8.5-8.5"/></Icon>
export const RotateCcw = p => <Icon {...p}><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/></Icon>
export const Trash2 = p => <Icon {...p}><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5m4-5v5"/></Icon>
export const Send = p => <Icon {...p}><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></Icon>
export const ShieldCheck = p => <Icon {...p}><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></Icon>
export const Sparkles = p => <Icon {...p}><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3ZM19 14l1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z"/></Icon>
export const Square = p => <Icon {...p}><rect x="6" y="6" width="12" height="12" rx="1"/></Icon>
export const Volume2 = p => <Icon {...p}><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"/></Icon>
export const VolumeX = p => <Icon {...p}><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 5 6m0-6-5 6"/></Icon>
export const X = p => <Icon {...p}><path d="m18 6-12 12M6 6l12 12"/></Icon>
