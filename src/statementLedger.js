const TIME_ZONE = 'Asia/Kolkata'

export function statementDateKey(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date).map(part => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function getStatementMedicineNames(order) {
  return (order.items || []).map(item => {
    const name = String(item.medicineName || item.name || item.productName || '').trim()
    if (!name) return ''
    const quantity = String(item.quantity ?? item.qty ?? '').trim()
    const unit = String(item.unit || item.quantityType || '').trim()
    return [name, quantity ? `${quantity}${unit ? ` ${unit}` : ''}` : ''].filter(Boolean).join(' - ')
  }).filter(Boolean).join('; ')
}

export function buildClientStatementEntries(orders = []) {
  const entries = []
  const addEntry = entry => {
    const date = entry.date || ''
    if (!Number.isFinite(Date.parse(date))) return
    entries.push({ debit: 0, credit: 0, medicineItems: '', ...entry })
  }
  for (const order of orders) {
    const due = Math.max(0, Number(order.amountDue || 0))
    const medicineItems = getStatementMedicineNames(order)
    if (due > 0 && order.status !== 'Rejected') {
      addEntry({ key: 'bill:' + order.id, date: order.amountDueUpdatedAt || order.date || order.createdAt, orderId: order.id, description: 'Order bill', detail: '', medicineItems, debit: due, credit: 0, status: order.status || 'Order placed', reference: '' })
      if (order.status === 'Cancelled' && order.cancelledAt) {
        addEntry({ key: 'void:' + order.id, date: order.cancelledAt, orderId: order.id, description: 'Cancelled order bill reversed', detail: 'Order cancellation', medicineItems, debit: 0, credit: due, status: 'Cancelled', reference: '' })
      }
    }
    for (const payment of order.payments || []) {
      if (['Paid', 'Verified'].includes(payment.status)) {
        const amount = Math.max(0, Number(payment.amountApplied ?? payment.amount ?? 0))
        if (amount > 0) {
          const provider = payment.provider === 'Account credit' ? 'Account credit' : (payment.provider || 'Payment')
          const reference = payment.reference || payment.razorpayPaymentId || payment.cashfreePaymentId || payment.payuPaymentId || payment.payuTxnId || payment.easebuzzPaymentId || payment.easebuzzTxnId || ''
          addEntry({ key: 'payment:' + order.id + ':' + payment.id, date: payment.paidAt || payment.reviewedAt || payment.submittedAt || payment.createdAt, orderId: order.id, description: provider + ' payment', detail: reference, medicineItems, debit: 0, credit: amount, status: payment.status, reference })
        }
      }
      const refunds = payment.refunds?.length ? payment.refunds : payment.refundStatus ? [{ id: payment.refundId || 'refund', amount: payment.amountRefunded || payment.amount, status: payment.refundStatus, reason: payment.refundFailureReason || '', updatedAt: payment.refundUpdatedAt }] : []
      for (const [index, refund] of refunds.entries()) {
        if (refund.allocationOrderId && refund.allocationOrderId !== order.id) continue
        const refundStatus = String(refund.status || payment.refundStatus || 'pending').toLowerCase()
        const refundDate = refund.processedAt || refund.updatedAt || refund.createdAt || payment.refundUpdatedAt || payment.paidAt || payment.submittedAt
        const refundAmount = Math.max(0, Number(refund.billCreditAmount ?? refund.amount ?? 0))
        const statusLabel = ({ processed: 'Refunded', pending: 'Refund processing', initiating: 'Starting refund', failed: 'Refund failed', manual_review: 'Agency review' })[refundStatus] || refundStatus.replaceAll('_', ' ')
        const reference = refund.id || refund.receipt || ''
        addEntry({ key: 'refund:' + order.id + ':' + payment.id + ':' + (refund.id || index), date: refundDate, orderId: order.id, description: 'Refund from ' + (payment.originalProvider || payment.provider || 'payment provider'), detail: reference || refund.reason || '', medicineItems, debit: refundStatus === 'processed' ? refundAmount : 0, credit: 0, status: statusLabel, reference })
      }
    }
  }
  entries.sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || String(a.orderId).localeCompare(String(b.orderId)) || a.key.localeCompare(b.key))
  let runningBalance = 0
  for (const entry of entries) {
    runningBalance = Math.round((runningBalance + Number(entry.debit || 0) - Number(entry.credit || 0) + Number.EPSILON) * 100) / 100
    entry.balance = runningBalance
  }
  return entries
}

export function getStatementLedgerSummary(orders = [], fromDate, toDate) {
  const entries = buildClientStatementEntries(orders)
  const periodEntries = entries.filter(entry => {
    const key = statementDateKey(entry.date)
    return key && key >= fromDate && key <= toDate
  })
  const openingBalance = [...entries].reverse().find(entry => statementDateKey(entry.date) < fromDate)?.balance || 0
  const closingBalance = [...entries].reverse().find(entry => statementDateKey(entry.date) <= toDate)?.balance || openingBalance
  const totalDebits = periodEntries.reduce((sum, entry) => sum + Number(entry.debit || 0), 0)
  const totalCredits = periodEntries.reduce((sum, entry) => sum + Number(entry.credit || 0), 0)
  return { entries, periodEntries, openingBalance, closingBalance, totalDebits, totalCredits }
}
