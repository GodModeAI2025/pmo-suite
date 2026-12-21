import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'
broadcastResponseToMainFrame().catch(() => {
  document.querySelector('p').textContent =
    'Anmeldung beendet. Schließe das Fenster und öffne die Microsoft-Anmeldung erneut in der PMO Suite.'
})
