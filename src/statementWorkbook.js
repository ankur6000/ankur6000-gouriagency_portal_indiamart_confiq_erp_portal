function xmlEscape(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function asBytes(value) {
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
}

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const files = new Map()
  let offset = 0
  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const flags = view.getUint16(offset + 6, true)
    const method = view.getUint16(offset + 8, true)
    const size = view.getUint32(offset + 18, true)
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    if (method !== 0 || (flags & 0x0008)) throw new Error('Could not prepare the Excel chart in this workbook.')
    const nameStart = offset + 30
    const dataStart = nameStart + nameLength + extraLength
    const name = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLength))
    files.set(name, bytes.slice(dataStart, dataStart + size))
    offset = dataStart + size
  }
  if (!files.size) throw new Error('Could not prepare the Excel chart in this workbook.')
  return files
}

function writeZip(files) {
  const encoder = new TextEncoder()
  const localParts = []
  const centralParts = []
  let localOffset = 0
  const dosDate = 0x5c87
  const dosTime = 0
  const u16 = (view, at, value) => view.setUint16(at, value, true)
  const u32 = (view, at, value) => view.setUint32(at, value >>> 0, true)
  for (const [name, dataValue] of files) {
    const nameBytes = encoder.encode(name)
    const data = asBytes(dataValue)
    const checksum = crc32(data)
    const local = new Uint8Array(30 + nameBytes.length + data.length)
    const lv = new DataView(local.buffer)
    u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800); u16(lv, 8, 0)
    u16(lv, 10, dosTime); u16(lv, 12, dosDate); u32(lv, 14, checksum); u32(lv, 18, data.length); u32(lv, 22, data.length)
    u16(lv, 26, nameBytes.length); u16(lv, 28, 0)
    local.set(nameBytes, 30); local.set(data, 30 + nameBytes.length)
    localParts.push(local)
    const central = new Uint8Array(46 + nameBytes.length)
    const cv = new DataView(central.buffer)
    u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x0800); u16(cv, 10, 0)
    u16(cv, 12, dosTime); u16(cv, 14, dosDate); u32(cv, 16, checksum); u32(cv, 20, data.length); u32(cv, 24, data.length)
    u16(cv, 28, nameBytes.length); u16(cv, 30, 0); u16(cv, 32, 0); u16(cv, 34, 0); u16(cv, 36, 0); u32(cv, 38, 0); u32(cv, 42, localOffset)
    central.set(nameBytes, 46); centralParts.push(central)
    localOffset += local.length
  }
  const centralOffset = localOffset
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  u32(ev, 0, 0x06054b50); u16(ev, 4, 0); u16(ev, 6, 0); u16(ev, 8, files.size); u16(ev, 10, files.size)
  u32(ev, 12, centralSize); u32(ev, 16, centralOffset); u16(ev, 20, 0)
  return new Blob([...localParts, ...centralParts, end]).arrayBuffer().then(buffer => new Uint8Array(buffer))
}

function updateStyles(xml) {
  const appendCollection = (tag, children) => {
    const openingStart = xml.indexOf('<' + tag)
    const openingEnd = xml.indexOf('>', openingStart)
    const closingStart = xml.indexOf('</' + tag + '>', openingEnd)
    if (openingStart < 0 || openingEnd < 0 || closingStart < 0) throw new Error('Could not format the Excel statement.')
    const opening = xml.slice(openingStart, openingEnd + 1)
    const countMatch = opening.match(/count="(\d+)"/)
    const base = countMatch ? Number(countMatch[1]) : 0
    const updatedOpening = countMatch ? opening.replace(countMatch[0], 'count="' + (base + children.length) + '"') : opening.replace('>', ' count="' + children.length + '">')
    xml = xml.slice(0, openingStart) + updatedOpening + xml.slice(openingEnd + 1, closingStart) + children.join('') + xml.slice(closingStart)
    return base
  }
  const fontBase = appendCollection('fonts', [
    '<font><b/><sz val="18"/><color rgb="FFFFFFFF"/><name val="Aptos Display"/></font>',
    '<font><i/><sz val="9"/><color rgb="FFDCE8DF"/><name val="Aptos"/></font>',
    '<font><b/><sz val="9"/><color rgb="FF53675A"/><name val="Aptos"/></font>',
    '<font><sz val="10"/><color rgb="FF283B2F"/><name val="Aptos"/></font>',
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Aptos"/></font>',
    '<font><b/><sz val="10"/><color rgb="FFB42318"/><name val="Aptos"/></font>',
    '<font><b/><sz val="10"/><color rgb="FF257247"/><name val="Aptos"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF214B36"/><name val="Aptos"/></font>',
    '<font><sz val="9"/><color rgb="FF46574B"/><name val="Aptos"/></font>'
  ])
  const fillBase = appendCollection('fills', [
    '<fill><patternFill patternType="solid"><fgColor rgb="FF315A47"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF1F5EF"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF1EF"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEEF7EE"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAF7"/><bgColor indexed="64"/></patternFill></fill>'
  ])
  const borderBase = appendCollection('borders', [
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE1E8E0"/></bottom><diagonal/></border>'
  ])
  const alignment = (horizontal, wrap = '1') => '<alignment horizontal="' + horizontal + '" vertical="center" wrapText="' + wrap + '"/>'
  const numFmtStart = xml.indexOf('<numFmts')
  const numFmtEnd = numFmtStart >= 0 ? xml.indexOf('</numFmts>', numFmtStart) : -1
  const existingNumFmtXml = numFmtStart >= 0 && numFmtEnd >= 0 ? xml.slice(numFmtStart, numFmtEnd) : ''
  const existingFormatIds = [...existingNumFmtXml.matchAll(/numFmtId="(\d+)"/g)].map(match => Number(match[1]))
  const currencyFormatId = Math.max(163, ...existingFormatIds) + 1
  const makeXf = (font, fill, options = {}) => {
    const numFmt = options.currency ? String(currencyFormatId) : '0'
    const fillId = fill === null ? '0' : String(fillBase + fill)
    const borderId = options.border ? String(borderBase) : '0'
    const body = '<xf numFmtId="' + numFmt + '" fontId="' + (fontBase + font) + '" fillId="' + fillId + '" borderId="' + borderId + '" xfId="0" applyFont="1" applyFill="1"' + (options.border ? ' applyBorder="1"' : '') + (options.currency ? ' applyNumberFormat="1"' : '') + ' applyAlignment="1">' + alignment(options.align || 'left', options.wrap === false ? '0' : '1') + '</xf>'
    return body
  }
  const xfBase = appendCollection('cellXfs', [
    makeXf(0, 0, { border: true }),
    makeXf(1, 0, { border: true }),
    makeXf(2, 1, { border: true }),
    makeXf(3, null, { border: true }),
    makeXf(6, 3, { currency: true, align: 'right', border: true, wrap: false }),
    makeXf(5, 2, { border: true }),
    makeXf(6, 3, { border: true }),
    makeXf(7, 3, { currency: true, align: 'right', border: true, wrap: false }),
    makeXf(4, 0, { border: true }),
    makeXf(4, 0, { border: true, align: 'center' }),
    makeXf(5, 2, { currency: true, align: 'right', border: true, wrap: false }),
    makeXf(6, 3, { currency: true, align: 'right', border: true, wrap: false }),
    makeXf(8, null, { border: true }),
    makeXf(8, 4, { border: true }),
    makeXf(8, 1, { border: true, align: 'center' })
  ])
  const customFmt = '<numFmt numFmtId="' + currencyFormatId + '" formatCode="&quot;INR &quot;#,##0.00;[Red]-&quot;INR &quot;#,##0.00"/>'
  if (xml.includes('<numFmts')) {
    const tagStart = xml.indexOf('<numFmts')
    const openEnd = xml.indexOf('>', tagStart)
    const close = xml.indexOf('</numFmts>', openEnd)
    const open = xml.slice(tagStart, openEnd + 1)
    const count = Number((open.match(/count="(\d+)"/) || [])[1] || 0)
    const updatedOpen = /count="\d+"/.test(open) ? open.replace(/count="\d+"/, 'count="' + (count + 1) + '"') : open.replace('>', ' count="' + (count + 1) + '">')
    xml = xml.slice(0, tagStart) + updatedOpen + xml.slice(openEnd + 1, close) + customFmt + xml.slice(close)
  } else {
    const fontsIndex = xml.indexOf('<fonts')
    xml = xml.slice(0, fontsIndex) + '<numFmts count="1">' + customFmt + '</numFmts>' + xml.slice(fontsIndex)
  }
  return {
    xml,
    styles: {
      title: xfBase, subtitle: xfBase + 1, metaLabel: xfBase + 2, metaValue: xfBase + 3,
      openingMoney: xfBase + 4, debitLabel: xfBase + 5, creditLabel: xfBase + 6,
      closingMoney: xfBase + 7, section: xfBase + 8, tableHeader: xfBase + 9,
      debitMoney: xfBase + 10, creditMoney: xfBase + 11, row: xfBase + 12,
      altRow: xfBase + 13, centered: xfBase + 14
    }
  }
}

function styleCell(xml, address, style) {
  const marker = '<c r="' + address + '"'
  const start = xml.indexOf(marker)
  if (start < 0) return xml
  const end = xml.indexOf('>', start)
  let opening = xml.slice(start, end)
  if (/\bs="\d+"/.test(opening)) opening = opening.replace(/\bs="\d+"/, 's="' + style + '"')
  else opening += ' s="' + style + '"'
  return xml.slice(0, start) + opening + xml.slice(end)
}

function makeShape(id, name, startCol, startRow, endCol, endRow, title, amount, color) {
  const pale = color === 'B42318' ? 'FFF1EF' : 'EEF7EE'
  return '<xdr:twoCellAnchor><xdr:from><xdr:col>' + startCol + '</xdr:col><xdr:colOff>60000</xdr:colOff><xdr:row>' + startRow + '</xdr:row><xdr:rowOff>50000</xdr:rowOff></xdr:from><xdr:to><xdr:col>' + endCol + '</xdr:col><xdr:colOff>-60000</xdr:colOff><xdr:row>' + endRow + '</xdr:row><xdr:rowOff>-50000</xdr:rowOff></xdr:to><xdr:sp><xdr:nvSpPr><xdr:cNvPr id="' + id + '" name="' + name + '"/><xdr:cNvSpPr/></xdr:nvSpPr><xdr:spPr><a:xfrm/><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="' + pale + '"/></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:ln></xdr:spPr><xdr:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="l"/><a:r><a:rPr b="1" sz="1000"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:rPr><a:t>' + xmlEscape(title) + '</a:t></a:r><a:endParaRPr lang="en-US"/></a:p><a:p><a:pPr algn="l"/><a:r><a:rPr b="1" sz="1500"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:rPr><a:t>' + xmlEscape(amount) + '</a:t></a:r><a:endParaRPr lang="en-US"/></a:p></xdr:txBody></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>'
}

function pieChartXml(debit, credit) {
  const d = Number(debit || 0).toFixed(2)
  const c = Number(credit || 0).toFixed(2)
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:date1904 val="0"/><c:lang val="en-IN"/><c:roundedCorners val="1"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr/></a:pPr><a:r><a:rPr lang="en-US" sz="1400" b="1"/><a:t>Statement debit and credit</a:t></a:r><a:endParaRPr lang="en-US"/></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/><c:pieChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/><c:dPt><c:idx val="0"/><c:spPr><a:solidFill><a:srgbClr val="C84A43"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt><c:dPt><c:idx val="1"/><c:spPr><a:solidFill><a:srgbClr val="4C8A61"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt><c:dLbls><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="1"/><c:showPercent val="1"/><c:showLeaderLines val="1"/></c:dLbls><c:cat><c:strRef><c:f>Summary!$A$15:$A$16</c:f><c:strCache><c:ptCount val="2"/><c:pt idx="0"><c:v>Total debit</c:v></c:pt><c:pt idx="1"><c:v>Total credit</c:v></c:pt></c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>Summary!$B$15:$B$16</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="2"/><c:pt idx="0"><c:v>' + d + '</c:v></c:pt><c:pt idx="1"><c:v>' + c + '</c:v></c:pt></c:numCache></c:numRef></c:val></c:ser><c:firstSliceAng val="270"/></c:pieChart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea><c:legend><c:legendPos val="b"/><c:layout/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/><c:showDLblsOverMax val="0"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000"/></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr></c:chartSpace>'
}

export async function addStatementPieChart(input, { debit, credit }) {
  const files = readZip(asBytes(input))
  const sheetPath = 'xl/worksheets/sheet1.xml'
  const stylesPath = 'xl/styles.xml'
  const styled = updateStyles(new TextDecoder().decode(files.get(stylesPath)))
  const styles = styled.styles
  let sheet = new TextDecoder().decode(files.get(sheetPath))
  if (!sheet) throw new Error('Could not add the chart to the statement workbook.')
  sheet = styleCell(sheet, 'A1', styles.title)
  for (const cell of ['A2', 'A3', 'A4', 'A5']) sheet = styleCell(sheet, cell, styles.metaLabel)
  for (const cell of ['B2', 'B3', 'B4', 'B5']) sheet = styleCell(sheet, cell, styles.metaValue)
  sheet = styleCell(sheet, 'A6', styles.metaLabel); sheet = styleCell(sheet, 'B6', styles.openingMoney)
  sheet = styleCell(sheet, 'A7', styles.debitLabel); sheet = styleCell(sheet, 'B7', styles.debitMoney)
  sheet = styleCell(sheet, 'A8', styles.creditLabel); sheet = styleCell(sheet, 'B8', styles.creditMoney)
  sheet = styleCell(sheet, 'A9', styles.creditLabel); sheet = styleCell(sheet, 'B9', styles.closingMoney)
  sheet = styleCell(sheet, 'A13', styles.section); sheet = styleCell(sheet, 'B13', styles.section)
  sheet = styleCell(sheet, 'A14', styles.tableHeader); sheet = styleCell(sheet, 'B14', styles.tableHeader)
  sheet = styleCell(sheet, 'A15', styles.debitLabel); sheet = styleCell(sheet, 'B15', styles.debitMoney)
  sheet = styleCell(sheet, 'A16', styles.creditLabel); sheet = styleCell(sheet, 'B16', styles.creditMoney)
  if (!sheet.includes('r:id="rIdStatementDrawing"')) {
    if (!sheet.includes('xmlns:r=')) sheet = sheet.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ')
    sheet = sheet.replace('</worksheet>', '<drawing r:id="rIdStatementDrawing"/></worksheet>')
  }
  files.set(sheetPath, new TextEncoder().encode(sheet))

  const transactionsPath = 'xl/worksheets/sheet2.xml'
  let transactions = new TextDecoder().decode(files.get(transactionsPath) || new Uint8Array())
  if (transactions) {
    const maxRow = Math.max(1, ...[...transactions.matchAll(/r="[A-I](\d+)"/g)].map(match => Number(match[1]) || 1))
    for (const column of 'ABCDEFGHI') transactions = styleCell(transactions, column + '1', styles.tableHeader)
    for (let row = 2; row <= maxRow; row++) {
      const rowStyle = row % 2 === 0 ? styles.altRow : styles.row
      for (const column of 'ABCDEFGHI') transactions = styleCell(transactions, column + row, rowStyle)
      transactions = styleCell(transactions, 'D' + row, styles.centered)
      transactions = styleCell(transactions, 'E' + row, styles.debitMoney)
      transactions = styleCell(transactions, 'F' + row, styles.creditMoney)
      transactions = styleCell(transactions, 'G' + row, styles.closingMoney)
    }
    files.set(transactionsPath, new TextEncoder().encode(transactions))
  }
  files.set(stylesPath, new TextEncoder().encode(styled.xml))

  const relationshipPath = 'xl/worksheets/_rels/sheet1.xml.rels'
  files.set(relationshipPath, new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStatementDrawing" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>'))
  files.set('xl/drawings/_rels/drawing1.xml.rels', new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/></Relationships>'))
  const chartAnchor = '<xdr:twoCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>50000</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>30000</xdr:rowOff></xdr:from><xdr:to><xdr:col>10</xdr:col><xdr:colOff>-50000</xdr:colOff><xdr:row>17</xdr:row><xdr:rowOff>-30000</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Statement debit and credit pie chart"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>'
  const drawings = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + chartAnchor + makeShape(3, 'Total debit', 0, 18, 4, 21, 'TOTAL DEBIT', 'INR ' + Number(debit || 0).toFixed(2), 'B42318') + makeShape(4, 'Total credit', 4, 18, 8, 21, 'TOTAL CREDIT', 'INR ' + Number(credit || 0).toFixed(2), '257247') + '</xdr:wsDr>'
  files.set('xl/drawings/drawing1.xml', new TextEncoder().encode(drawings))
  files.set('xl/charts/chart1.xml', new TextEncoder().encode(pieChartXml(debit, credit)))
  let types = new TextDecoder().decode(files.get('[Content_Types].xml'))
  if (!types.includes('/xl/drawings/drawing1.xml')) types = types.replace('</Types>', '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>')
  if (!types.includes('/xl/charts/chart1.xml')) types = types.replace('</Types>', '<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>')
  files.set('[Content_Types].xml', new TextEncoder().encode(types))
  return writeZip(files)
}
