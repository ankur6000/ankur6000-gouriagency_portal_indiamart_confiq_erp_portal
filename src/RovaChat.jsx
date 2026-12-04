import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Paperclip, Send, Sparkles, X } from './icons.jsx'
import { readMedicineOrderSheet } from './orderSheet.js'
import './rova.css'

const API = '/api'
const MAX_FILE_BYTES = 5 * 1024 * 1024
const ORDER_SHEET_TYPE = 'application/vnd.gouriagency.order-sheet+json'

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('That file could not be read.'))
    reader.readAsDataURL(file)
  })
}

function welcomeText(name) {
  return 'Hello' + (name ? ' ' + name : '') + '! I am ROVA, your Gouri Agency workspace assistant. Ask in English, Hindi, Bengali, or a mix of languages. I can help with your account, orders, analysis, code, and clear profile updates. Photos, holidays, and bulk-order files use their own steps.'
}

function formatMoney(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value || 0))
}

function RovaMark({ small = false }) {
  return <span className={`rova-mark${small ? ' is-small' : ''}`} aria-hidden="true"><span className="rova-mark-face">🤖</span></span>
}

export default function RovaChat({ user, orders = [], onNavigate, onPlaceOrderDraft, onProfileUpdated, onOrderUpdated }) {
  const name = user?.profile?.ownerName || user?.profile?.shopName || user?.name || ''
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(() => [{ id: 'welcome', role: 'assistant', text: welcomeText(name) }])
  const [draft, setDraft] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [busy, setBusy] = useState(false)
  const [actionBusy, setActionBusy] = useState('')
  const [error, setError] = useState('')
  const [fileError, setFileError] = useState('')
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const fileRef = useRef(null)
  const chimePlayedRef = useRef(false)

  useEffect(() => {
    setMessages([{ id: 'welcome', role: 'assistant', text: welcomeText(name) }])
    setAttachment(null)
  }, [user?.token])

  useEffect(() => {
    if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, open, busy])

  const playWelcomeChime = () => {
    if (chimePlayedRef.current || typeof window === 'undefined') return
    chimePlayedRef.current = true
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return
      const context = new AudioContextClass()
      const gain = context.createGain()
      gain.gain.setValueAtTime(0.0001, context.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.035, context.currentTime + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.24)
      gain.connect(context.destination)
      const oscillator = context.createOscillator()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(660, context.currentTime)
      oscillator.frequency.setValueAtTime(880, context.currentTime + 0.09)
      oscillator.connect(gain)
      oscillator.start()
      oscillator.stop(context.currentTime + 0.25)
      oscillator.onended = () => context.close().catch(() => {})
    } catch { /* Audio is optional; chat remains usable if the browser blocks it. */ }
  }

  const openAssistant = () => {
    setOpen(true)
    playWelcomeChime()
    window.setTimeout(() => inputRef.current?.focus(), 80)
  }

  const chooseFile = async file => {
    setFileError('')
    if (!file) return
    const extension = String(file.name || '').split('.').pop().toLowerCase()
    if (['csv', 'xlsx'].includes(extension)) {
      try {
        const items = await readMedicineOrderSheet(file)
        setAttachment({ name: file.name, type: ORDER_SHEET_TYPE, items })
      } catch (readError) { setFileError(readError.message || 'Could not read this order sheet.') }
      return
    }
    if (file.size > MAX_FILE_BYTES) { setFileError('Choose an image or PDF up to 5 MB.'); return }
    const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf']
    if (!allowedTypes.includes(file.type)) { setFileError('ROVA accepts JPG, PNG, PDF, CSV, and Excel (.xlsx) files.'); return }
    try {
      const data = await readFileAsDataUrl(file)
      setAttachment({ name: file.name, type: file.type, data })
    } catch (readError) { setFileError(readError.message) }
  }

  const sendMessage = async (event, presetText) => {
    event?.preventDefault()
    if (busy || (!draft.trim() && !attachment && !presetText)) return
    const text = String(presetText || draft).trim() || (attachment?.type === ORDER_SHEET_TYPE ? `Please prepare an order from this spreadsheet: ${attachment.name}` : attachment ? `Please analyze this file: ${attachment.name}` : '')
    const userMessage = { id: crypto.randomUUID(), role: 'user', text, ...(attachment ? { fileName: attachment.name } : {}) }
    const history = messages.filter(message => message.id !== 'welcome').slice(-10).map(message => ({ role: message.role, content: message.text }))
    setDraft('')
    setError('')
    const fileToSend = attachment
    setAttachment(null)
    if (fileToSend?.type === ORDER_SHEET_TYPE) {
      const itemCount = fileToSend.items.length
      setMessages(previous => [...previous,
        userMessage,
        {
          id: crypto.randomUUID(), role: 'assistant',
          text: `I read ${itemCount} medicine row${itemCount === 1 ? '' : 's'} from "${fileToSend.name}". Review the preview, then choose Review imported order to load every row into your order form. You can edit the rows there before submitting.`,
          action: { type: 'place_order', source: 'spreadsheet', items: fileToSend.items }
        }
      ])
      return
    }
    setMessages(previous => [...previous, userMessage])
    setBusy(true)
    try {
      const response = await fetch(`${API}/client/rova/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({ message: text, history, file: fileToSend })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `ROVA request failed (HTTP ${response.status}). Please check the server logs and try again.`)
      const action = data.action && typeof data.action === 'object' ? data.action : { type: 'none' }
      const immediateProfileFields = ['ownerName', 'email', 'mobile', 'shopAddress', 'pincode', 'city', 'state', 'country', 'drugLicenseNumber']
      const hasProfileChanges = action.type === 'update_profile' && immediateProfileFields.some(field => typeof action.profileUpdates?.[field] === 'string' && action.profileUpdates[field].trim())
      const hasAddressChange = action.type === 'update_address' && typeof action.address === 'string' && action.address.trim()
      const assistantMessage = { id: crypto.randomUUID(), role: 'assistant', text: data.reply || 'I am here to help. Could you tell me a little more?', action }
      if (hasProfileChanges || hasAddressChange) {
        setMessages(previous => [...previous, { ...assistantMessage, action: null }])
        await handleAction(assistantMessage, action, data.successReply)
      } else {
        setMessages(previous => [...previous, assistantMessage])
      }
    } catch (sendError) {
      setMessages(previous => [...previous, { id: crypto.randomUUID(), role: 'assistant', text: 'I couldn’t reach the assistant service just now. Your account and order data are unchanged. Please try again in a moment.' }])
      setError(sendError.message)
    } finally { setBusy(false) }
  }

  const appendAssistant = text => setMessages(previous => [...previous, { id: crypto.randomUUID(), role: 'assistant', text }])

  const handleAction = async (message, action, successReply = '') => {
    if (!action || action.type === 'none') return
    const actionKey = `${message.id}:${action.type}`
    if (actionBusy) return
    setActionBusy(actionKey)
    setError('')
    try {
      if (action.type === 'place_order') {
        const items = Array.isArray(action.items) ? action.items.filter(item => String(item?.name || '').trim() && String(item?.quantity || '').trim()).slice(0, 100).map(item => ({ name: String(item.name).trim(), quantity: String(item.quantity).trim() })) : []
        if (!items.length) throw new Error('I need a medicine name and quantity first. Add both in a message, then ask me to prepare the order.')
        onPlaceOrderDraft(items)
        onNavigate('orders')
        appendAssistant('I’ve prepared the medicine rows in your order form. Please review every item and submit the order yourself. It will then be sent to the agency for approval, and the portal will create the separate order PDF.')
      } else if (action.type === 'update_profile') {
        const allowedFields = ['ownerName', 'email', 'mobile', 'shopAddress', 'pincode', 'city', 'state', 'country', 'drugLicenseNumber']
        const profileUpdates = action.profileUpdates && typeof action.profileUpdates === 'object' ? Object.fromEntries(Object.entries(action.profileUpdates).filter(([key, value]) => allowedFields.includes(key) && typeof value === 'string' && value.trim()).map(([key, value]) => [key, value.trim()])) : {}
        if (Object.keys(profileUpdates).length) {
          const response = await fetch(`${API}/profile`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify(profileUpdates) })
          const data = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(data.error || 'The profile update was not accepted.')
          onProfileUpdated(data.profile)
          appendAssistant(successReply || 'Your requested profile details were saved and reflected in your workspace.')
        } else {
          onNavigate('profile')
          appendAssistant('Your profile is open. Use Edit to change the available details and Save to confirm. Verified GST identity details remain protected by the portal’s registration rules.')
        }
      } else if (action.type === 'update_address') {
        const address = String(action.address || '').trim()
        if (!address) throw new Error('Please include the complete new shop address so I can show it for confirmation.')
        const profileUpdates = { shopAddress: address }
        for (const key of ['pincode', 'city', 'state', 'country']) if (typeof action[key] === 'string' && action[key].trim()) profileUpdates[key] = action[key].trim()
        const response = await fetch(`${API}/profile`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify(profileUpdates) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'The address update was not accepted.')
        onProfileUpdated(data.profile)
        appendAssistant(successReply || 'Your address was updated in your client record.')
      } else if (action.type === 'verify_gst') {
        const gstin = String(action.gstin || '').toUpperCase().replace(/\s+/g, '')
        if (!gstin) throw new Error('Send me the GSTIN you want checked.')
        const response = await fetch(`${API}/gst/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gstin }) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data.verified) throw new Error(data.error || 'GST could not be verified automatically. You can still update ordinary editable profile fields manually.')
        const currentGstin = String(user?.profile?.gstNumber || '').replace(/\s+/g, '').toUpperCase()
        setMessages(previous => [...previous, {
          id: crypto.randomUUID(), role: 'assistant',
          text: 'I verified this GSTIN with the configured GST service. Review the official details below. Your profile will change only if you choose Apply.',
          action: { type: 'update_verified_gst', gstin, proof: data.proof, registeredName: data.registeredName, address: data.address, pincode: data.pincode, city: data.city, state: data.state, country: data.country }
        }])
      } else if (action.type === 'update_verified_gst') {
        const response = await fetch(`${API}/client/profile/verified-gst`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
          body: JSON.stringify({ gstin: action.gstin, proof: action.proof })
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'GST was verified, but the profile could not be updated.')
        onProfileUpdated(data.profile)
        appendAssistant(`Verified GST details were saved to your profile and admin record. ${data.emailStatus === 'sent' ? 'A confirmation email was sent.' : ''}`)
      } else if (action.type === 'cancel_order') {
        const orderId = String(action.orderId || '').trim().toUpperCase()
        const order = orders.find(item => String(item.id || '').toUpperCase() === orderId)
        if (!order) throw new Error('I couldn’t match that order to your signed-in account. Check the order number and try again.')
        const response = await fetch(`${API}/client/orders/${encodeURIComponent(order.id)}/cancel`, { method: 'POST', headers: { Authorization: `Bearer ${user.token}` } })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'This order cannot be cancelled from the client portal.')
        onOrderUpdated(data.order)
        onNavigate('cancelled-orders')
        appendAssistant(`Order ${order.id} was cancelled. ${data.refundSummary || 'Any eligible refund will be reconciled by the payment provider and shown in your refund history.'}`)
      } else if (action.type === 'pay_order') {
        onNavigate('pay-dues')
        appendAssistant('Your payment area is open. Select the bill or bills, choose a payment gateway, review any charges, and confirm checkout. I will not initiate a payment for you.')
      }
    } catch (actionError) {
      setError(actionError.message || 'That request could not be completed.')
      appendAssistant(actionError.message || 'That request could not be completed.')
    } finally { setActionBusy('') }
  }

  const actionLabel = action => action?.type === 'update_profile' && !Object.values(action.profileUpdates || {}).some(Boolean) ? 'Open profile' : action?.type === 'place_order' && action?.source === 'spreadsheet' ? 'Review imported order' : ({ place_order: 'Review order draft', update_profile: 'Confirm profile update', update_address: 'Confirm address update', verify_gst: 'Verify GST', update_verified_gst: 'Apply verified GST details', cancel_order: 'Confirm cancellation', pay_order: 'Open payment options' }[action?.type] || '')
  const renderAction = message => {
    const action = message.action
    if (!action || action.type === 'none') return null
    const actionKey = `${message.id}:${action.type}`
    const order = action.orderId ? orders.find(item => String(item.id || '').toUpperCase() === String(action.orderId).toUpperCase()) : null
    const items = Array.isArray(action.items) ? action.items.filter(item => item?.name && item?.quantity).slice(0, 100) : []
    const disabled = Boolean(actionBusy)
    return <div className="rova-action-card">
      {action.type === 'place_order' && <><strong>{action.source === 'spreadsheet' ? 'Imported order' : 'Order draft'}</strong><ul>{items.map((item, index) => <li key={`${item.name}-${index}`}>{item.name} <span>· {item.quantity}</span></li>)}</ul><small>ROVA prepares the rows. You review and submit the order form.</small></>}
      {action.type === 'update_profile' && <><strong>Profile update</strong>{action.profileUpdates && Object.entries(action.profileUpdates).filter(([, value]) => value).length ? <dl className="rova-change-list">{Object.entries(action.profileUpdates).filter(([, value]) => value).map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, ' $1').replace(/^./, letter => letter.toUpperCase())}</dt><dd>{value}</dd></div>)}</dl> : <p>Open your profile to review and edit your details.</p>}</>}
      {action.type === 'update_address' && <><strong>Address update</strong><p>{[action.address, action.city, action.state, action.pincode, action.country].filter(Boolean).join(', ') || 'Complete shop address was not recognized.'}</p><small>Confirm to save this address to your profile.</small></>}
      {action.type === 'verify_gst' && <><strong>GST verification</strong><p>ROVA will check this GSTIN with the configured verification service. Your profile will not change unless you review and confirm the verified details.</p></>}
      {action.type === 'update_verified_gst' && <><strong>Apply verified GST details?</strong><dl className="rova-change-list"><div><dt>GST number</dt><dd>{action.gstin}</dd></div><div><dt>Registered name</dt><dd>{action.registeredName}</dd></div><div><dt>Registered address</dt><dd>{[action.address, action.city, action.state, action.pincode, action.country].filter(Boolean).join(', ')}</dd></div></dl><small>This replaces the GST number and registered name/address on this profile. Existing orders keep their original record.</small></>}
      {action.type === 'cancel_order' && <><strong>Cancel {order?.id || action.orderId || 'order'}?</strong><p>{order ? `${order.status} · ${formatMoney(order.amountPaid)} paid · ${formatMoney(Math.max(0, Number(order.amountDue || 0) - Number(order.amountPaid || 0)))} balance` : 'The order number must match a bill in your account.'}</p><small>Confirming will submit cancellation through the portal; any eligible refund follows the payment provider’s process.</small></>}
      {action.type === 'pay_order' && <><strong>Payment options</strong><p>Open bills to select order balances and a gateway. Checkout requires your final confirmation.</p></>}
      <button type="button" className="rova-action-button" disabled={disabled || (action.type === 'cancel_order' && !order) || (action.type === 'place_order' && !items.length)} onClick={() => handleAction(message, action)}>{actionBusy === actionKey ? 'Working…' : actionLabel(action)} <ArrowUpRight size={14}/></button>
    </div>
  }

  return <div className="rova-widget">
    {open && <section className="rova-panel" aria-label="ROVA client assistant" aria-live="polite">
      <header className="rova-header"><div className="rova-header-brand"><RovaMark small/><div><strong>ROVA</strong><span>Gouri Agency assistant</span></div></div><div className="rova-header-tools"><span className="rova-online"><i/>ONLINE</span><button type="button" className="rova-close" onClick={() => setOpen(false)} aria-label="Close ROVA"><X size={18}/></button></div></header>
      <div className="rova-privacy-note"><Sparkles size={13}/> Your account summary, messages, and attached image or PDF content are sent to Groq for analysis. Groq may retain inference data for up to 30 days for reliability and abuse monitoring.</div>
      <div className="rova-messages" ref={listRef} aria-live="polite">
        {messages.map(message => <article className={`rova-message ${message.role}`} key={message.id}>
          {message.role === 'assistant' && <RovaMark small/>}
          <div className="rova-message-content"><p>{message.text}</p>{message.fileName && <small className="rova-file-chip">📎 {message.fileName}</small>}{renderAction(message)}<time>{message.role === 'assistant' ? 'ROVA' : 'YOU'}</time></div>
        </article>)}
        {busy && <div className="rova-typing"><RovaMark small/><span><i/><i/><i/></span><small>ROVA is thinking</small></div>}
      </div>
      <div className="rova-quick-prompts"><button type="button" onClick={event => sendMessage(event, 'Summarize my current orders and total outstanding balance.')}>My balances</button><button type="button" onClick={event => sendMessage(event, 'Help me prepare a new order.')}>New order</button><button type="button" onClick={event => sendMessage(event, 'Help me update my profile.')}>My profile</button></div>
      {error && <p className="rova-error" role="alert">{error}</p>}
      {fileError && <p className="rova-error" role="alert">{fileError}</p>}
      <form className="rova-composer" onSubmit={sendMessage}>
        {attachment && <div className="rova-attachment-preview"><span>📎 {attachment.name}</span><button type="button" aria-label="Remove attachment" onClick={() => setAttachment(null)}><X size={13}/></button></div>}
        <div className="rova-composer-row"><input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.pdf,.csv,.xlsx,image/jpeg,image/png,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={event => { chooseFile(event.currentTarget.files?.[0]); event.currentTarget.value = '' }}/><button type="button" className="rova-attach" aria-label="Attach image, PDF, CSV, or Excel order sheet" title="Attach JPG, PNG, PDF, CSV, or Excel (.xlsx)" disabled={busy} onClick={() => fileRef.current?.click()}><Paperclip size={17}/></button><input ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} maxLength={4000} placeholder="Ask ROVA anything…" aria-label="Message ROVA"/><button className="rova-send" type="submit" disabled={busy || (!draft.trim() && !attachment)} aria-label="Send message">{busy ? <span className="rova-send-spinner"/> : <Send size={16}/>}</button></div>
      </form>
      <small className="rova-footer-note">AI can make mistakes. ROVA does not give medical advice or approve orders.</small>
    </section>}
    {!open && <button type="button" className="rova-launcher" onClick={openAssistant} aria-label="Open ROVA assistant"><RovaMark/><span>Ask ROVA</span><i className="rova-launcher-spark"><Sparkles size={15}/></i></button>}
  </div>
}
