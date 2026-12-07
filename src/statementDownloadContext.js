export async function getStatementDownloadContext({ token }) {
  const consent = window.confirm('Would you like this statement PDF to include the public IP address used for this request and your device location? If you continue, your browser will ask separately for location permission. These details appear on this PDF only and are not saved to the portal database.')
  if (!consent) return { downloadedAt: new Date().toISOString(), location: 'Not shared', ipAddress: 'Not shared', delivery: 'download' }

  const locationPromise = new Promise(resolve => {
    if (!navigator.geolocation) return resolve('Unavailable on this browser')
    navigator.geolocation.getCurrentPosition(
      position => resolve('Lat ' + position.coords.latitude.toFixed(5) + ', Lon ' + position.coords.longitude.toFixed(5) + ' (accuracy +/-' + Math.round(position.coords.accuracy) + ' m)'),
      error => resolve(error.code === 1 ? 'Not shared (permission denied)' : 'Unavailable'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  })
  const responsePromise = fetch('/api/statement/download-context', {
    cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token }
  })
  const [location, response] = await Promise.all([locationPromise, responsePromise])
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Could not prepare statement download details. Please sign in again.')
  return { downloadedAt: new Date().toISOString(), location, ipAddress: String(data.ipAddress || 'Unavailable'), delivery: 'download' }
}
