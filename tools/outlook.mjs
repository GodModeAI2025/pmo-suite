import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { assert } from '../src/core.js'
export function manifest(root) {
  const url = new URL(root)
  assert(
    url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash,
    'Bitte die eigene HTTPS-Adresse ohne Parameter angeben.'
  )
  const base = url.href.replace(/\/?$/, '/').replaceAll('&', '&amp;')
  const icon = (n) => base + 'icon-' + n + '.png'
  const action = (item) => `<ExtensionPoint xsi:type="${item}ReadCommandSurface">
  <OfficeTab id="TabDefault"><Group id="Pmo${item}Group"><Label resid="GroupName"/>
  <Control xsi:type="Button" id="Pmo${item}Panel">
   <Label resid="Label"/><Supertip><Title resid="Label"/><Description resid="Hint"/></Supertip>
   <Icon><bt:Image size="16" resid="Icon16"/><bt:Image size="32" resid="Icon32"/><bt:Image size="80" resid="Icon80"/></Icon>
   <Action xsi:type="ShowTaskpane"><SourceLocation resid="App"/></Action>
  </Control></Group></OfficeTab></ExtensionPoint>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<OfficeApp xmlns="http://schemas.microsoft.com/office/appforoffice/1.1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0" xmlns:ov="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="MailApp">
 <Id>423a2b3c-4c12-48df-ae32-647ac9673d88</Id><Version>1.0.0.0</Version>
 <ProviderName>PMO Suite</ProviderName><DefaultLocale>de-DE</DefaultLocale>
 <DisplayName DefaultValue="PMO Suite"/>
 <Description DefaultValue="Projekte planen, Aufgaben aus Nachrichten erstellen und Kalenderzeiten berücksichtigen."/>
 <IconUrl DefaultValue="${icon(64)}"/><HighResolutionIconUrl DefaultValue="${icon(128)}"/>
 <SupportUrl DefaultValue="${base}index.html"/>
 <Hosts><Host Name="Mailbox"/></Hosts>
 <Requirements><Sets><Set Name="Mailbox" MinVersion="1.3"/></Sets></Requirements>
 <FormSettings><Form xsi:type="ItemRead"><DesktopSettings><SourceLocation DefaultValue="${base}index.html"/><RequestedHeight>450</RequestedHeight></DesktopSettings></Form></FormSettings>
 <Permissions>ReadItem</Permissions>
 <Rule xsi:type="RuleCollection" Mode="Or"><Rule xsi:type="ItemIs" ItemType="Message" FormType="Read"/><Rule xsi:type="ItemIs" ItemType="Appointment" FormType="Read"/></Rule>
 <DisableEntityHighlighting>false</DisableEntityHighlighting>
 <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="VersionOverridesV1_0">
 <Requirements><bt:Sets DefaultMinVersion="1.3"><bt:Set Name="Mailbox"/></bt:Sets></Requirements>
 <Hosts><Host xsi:type="MailHost"><DesktopFormFactor>
 <FunctionFile resid="Functions"/>
 ${action('Message')}
 ${action('AppointmentOrganizer').replace('AppointmentOrganizerReadCommandSurface', 'AppointmentOrganizerCommandSurface')}
 ${action('AppointmentAttendee').replace('AppointmentAttendeeReadCommandSurface', 'AppointmentAttendeeCommandSurface')}
 </DesktopFormFactor></Host></Hosts>
 <Resources><bt:Images>${[16, 32, 80].map((n) => '<bt:Image id="Icon' + n + '" DefaultValue="' + icon(n) + '"/>').join('')}</bt:Images>
 <bt:Urls><bt:Url id="App" DefaultValue="${base}index.html"/><bt:Url id="Functions" DefaultValue="${base}function.html"/></bt:Urls>
 <bt:ShortStrings><bt:String id="GroupName" DefaultValue="Projektbüro"/><bt:String id="Label" DefaultValue="PMO Suite"/></bt:ShortStrings>
 <bt:LongStrings><bt:String id="Hint" DefaultValue="Portfolio öffnen und ein Element nach Prüfung übernehmen."/></bt:LongStrings></Resources>
 </VersionOverrides>
</OfficeApp>
`
}
// Render the project's own three-layer brand at the sizes required by Outlook.
function logo(n) {
  const png = new PNG({ width: n, height: n })
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const offset = 4 * (y * n + x),
        acc = [0, 0, 0, 0]
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const a = ((x + (i + 0.5) / 4) * 40) / n,
            b = ((y + (j + 0.5) / 4) * 40) / n
          if (Math.hypot(Math.max(0, Math.abs(a - 20) - 8), Math.max(0, Math.abs(b - 20) - 8)) > 11) continue
          const q = Math.abs(a - 20),
            h = 14 + (12 - q) * 0.555
          let fill = 0
          if (q < 12.5 && Math.abs(b - 14) < (12.5 - q) * 0.56) fill = 1
          else if (q <= 12.6 && Math.abs(b - h - 5) < 1.17) fill = 0.85
          else if (q <= 12.6 && Math.abs(b - h - 10) < 1.17) fill = 0.59
          const v = (a + b) / 80
          ;[129 - 49 * v, 114 - 49 * v, 255 - 54 * v].forEach(
            (z, k) => (acc[k] += z * (1 - fill) + 255 * fill)
          )
          acc[3]++
        }
      for (let k = 0; k < 3; k++) png.data[offset + k] = Math.round(acc[k] / (acc[3] || 1))
      png.data[offset + 3] = Math.round((255 * acc[3]) / 16)
    }
  return PNG.sync.write(png)
}
export async function provision(url, folder) {
  const xml = manifest(url)
  const cdn = 'https://officeapis.public.onecdn.static.microsoft'
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const office = '<script src="' + cdn + '/1/office.js"></script>'
  const page = source
    .replace('<body>', '<body data-outlook>')
    .replace('script-src ', 'script-src ' + cdn + ' ')
    .replace('</head>', office + '</head>')
  await mkdir(folder, { recursive: true })
  const out = (f, text) => writeFile(resolve(folder, f), text)
  await out('index.html', page)
  await out('ms-auth.html', await readFile(new URL('../ms-auth.html', import.meta.url)))
  await out(
    'function.html',
    '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>PMO Suite</title>' +
      office +
      '</head><body><script>Office.onReady()</script></body></html>'
  )
  await out('manifest.xml', xml)
  for (const n of [16, 32, 64, 80, 128]) await out('icon-' + n + '.png', logo(n))
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert(process.argv[2], 'Adresse fehlt. npm run outlook -- https://pmo.example/outlook/')
  await provision(process.argv[2], fileURLToPath(new URL('../outlook-dist', import.meta.url)))
  console.log('Outlook-Paket in outlook-dist für', process.argv[2])
}
