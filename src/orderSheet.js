const MAX_ORDER_SHEET_BYTES = 10 * 1024 * 1024

function parseCsvRows(source) {
  const text = String(source || '').replace(/^\uFEFF/, '')
  const firstLine = text.split(/\r?\n/, 1)[0] || ''
  const delimiter = !firstLine.includes(',') && firstLine.includes(';') ? ';' : ','
  const rows = []
  let row = []; let field = ''; let quoted = false
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { field += '"'; index++ }
      else if (character === '"') quoted = false
      else field += character
    } else if (character === '"' && field.length === 0) quoted = true
    else if (character === delimiter) { row.push(field); field = '' }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += character
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  return rows
}

function zipEntriesFromXlsx(buffer) {
  const view = new DataView(buffer)
  const minEnd = Math.max(0, view.byteLength - 65_557)
  let endRecord = -1
  for (let offset = view.byteLength - 22; offset >= minEnd; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) { endRecord = offset; break }
  }
  if (endRecord < 0) throw new Error('This Excel workbook could not be read. Save it as .xlsx or upload a CSV file.')
  const count = view.getUint16(endRecord + 10, true)
  let offset = view.getUint32(endRecord + 16, true)
  const decoder = new TextDecoder()
  const entries = new Map()
  for (let index = 0; index < count; index++) {
    if (offset + 46 > view.byteLength || view.getUint32(offset, true) !== 0x02014b50) throw new Error('This Excel workbook has an invalid file table.')
    const method = view.getUint16(offset + 10, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const uncompressedSize = view.getUint32(offset + 24, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const localOffset = view.getUint32(offset + 42, true)
    if (offset + 46 + nameLength + extraLength + commentLength > view.byteLength) throw new Error('This Excel workbook has an invalid file table.')
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength))
    entries.set(name, { method, compressedSize, uncompressedSize, localOffset })
    offset += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

async function readXlsxEntry(buffer, entries, name) {
  const entry = entries.get(name)
  if (!entry) return null
  if (entry.uncompressedSize > 25 * 1024 * 1024) throw new Error('The Excel sheet is too large to import safely.')
  const view = new DataView(buffer)
  const local = entry.localOffset
  if (local + 30 > view.byteLength || view.getUint32(local, true) !== 0x04034b50) throw new Error('This Excel workbook contains an invalid sheet.')
  const dataOffset = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
  const endOffset = dataOffset + entry.compressedSize
  if (endOffset > buffer.byteLength) throw new Error('This Excel workbook contains an incomplete sheet.')
  const compressed = buffer.slice(dataOffset, endOffset)
  if (entry.method === 0) return new TextDecoder().decode(compressed)
  if (entry.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open this Excel workbook. Save it as CSV and upload the CSV instead.')
  try {
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return new TextDecoder().decode(await new Response(stream).arrayBuffer())
  } catch { throw new Error('Could not decompress this Excel workbook. Save it as CSV and upload the CSV instead.') }
}

function xmlElements(parent, localName) {
  return [...parent.getElementsByTagName('*')].filter(element => element.localName === localName)
}

function xmlText(parent) {
  return xmlElements(parent, 't').map(element => element.textContent || '').join('')
}

async function parseXlsxRows(file) {
  const buffer = await file.arrayBuffer()
  const entries = zipEntriesFromXlsx(buffer)
  const workbookText = await readXlsxEntry(buffer, entries, 'xl/workbook.xml')
  if (!workbookText) throw new Error('The Excel workbook does not contain a readable worksheet.')
  const workbook = new DOMParser().parseFromString(workbookText, 'application/xml')
  if (workbook.getElementsByTagName('parsererror').length) throw new Error('The Excel workbook has invalid worksheet metadata.')
  const firstSheet = xmlElements(workbook, 'sheet')[0]
  const relationshipId = firstSheet?.getAttribute('r:id') || firstSheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
  const relationshipsText = await readXlsxEntry(buffer, entries, 'xl/_rels/workbook.xml.rels')
  let worksheetPath = 'xl/worksheets/sheet1.xml'
  if (relationshipId && relationshipsText) {
    const relationships = new DOMParser().parseFromString(relationshipsText, 'application/xml')
    const relationship = xmlElements(relationships, 'Relationship').find(item => item.getAttribute('Id') === relationshipId)
    if (relationship?.getAttribute('Target')) {
      const target = relationship.getAttribute('Target').replace(/^\//, '')
      worksheetPath = target.startsWith('xl/') ? target : `xl/${target.replace(/^\.\//, '')}`
    }
  }
  const sheetText = await readXlsxEntry(buffer, entries, worksheetPath)
  if (!sheetText) throw new Error('The first worksheet could not be found in this Excel workbook.')
  const sheet = new DOMParser().parseFromString(sheetText, 'application/xml')
  if (sheet.getElementsByTagName('parsererror').length) throw new Error('The first worksheet contains invalid data.')
  const sharedText = await readXlsxEntry(buffer, entries, 'xl/sharedStrings.xml')
  const sharedStrings = sharedText ? xmlElements(new DOMParser().parseFromString(sharedText, 'application/xml'), 'si').map(xmlText) : []
  const rows = []
  for (const rowElement of xmlElements(sheet, 'row')) {
    const row = []
    for (const cell of [...rowElement.children].filter(element => element.localName === 'c')) {
      const letters = (cell.getAttribute('r') || '').match(/^[A-Z]+/i)?.[0] || ''
      let column = 0
      for (const letter of letters.toUpperCase()) column = column * 26 + letter.charCodeAt(0) - 64
      column--
      const valueElement = [...cell.children].find(element => element.localName === 'v')
      const inlineElement = [...cell.children].find(element => element.localName === 'is')
      let value = valueElement?.textContent || (inlineElement ? xmlText(inlineElement) : '')
      if (cell.getAttribute('t') === 's') value = sharedStrings[Number(value)] ?? ''
      if (column >= 0) row[column] = value
    }
    rows.push(row)
  }
  return rows
}

function toMedicineOrderRows(rows) {
  const nonEmpty = rows.filter(row => row.some(value => String(value ?? '').trim()))
  if (!nonEmpty.length) throw new Error('No medicine rows were found. Add “Medicine name” and “Quantity” columns to the sheet.')
  const normalizeHeading = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const names = new Set([
    'medicinename', 'medicine', 'productname', 'product', 'itemname', 'item', 'drugname',
    'दवाकानाम', 'दवाईकानाम', 'औषधिकानाम', 'मेडिसिनकानाम', 'ওষুধেরনাম', 'ঔষধেরনাম', 'মেডিসিনেরনাম', 'পণ্যেরনাম'
  ].map(normalizeHeading))
  const quantities = new Set([
    'quantity', 'qty', 'quantitypcs', 'quantityboxes', 'quantityboxespcs', 'pcs', 'boxes',
    'मात्रा', 'परिमाण', 'संख्या', 'क्वांटिटी', 'পরিমাণ', 'সংখ্যা', 'কোয়ান্টিটি'
  ].map(normalizeHeading))
  const headerRowIndex = nonEmpty.slice(0, 5).findIndex(row => {
    const headings = row.map(normalizeHeading)
    return headings.some(value => names.has(value)) && headings.some(value => quantities.has(value))
  })
  const header = headerRowIndex >= 0 ? nonEmpty[headerRowIndex].map(normalizeHeading) : nonEmpty[0].map(normalizeHeading)
  const nameColumn = header.findIndex(value => names.has(value))
  const quantityColumn = header.findIndex(value => quantities.has(value))
  const hasHeader = headerRowIndex >= 0 && nameColumn >= 0 && quantityColumn >= 0
  const dataRows = hasHeader ? nonEmpty.slice(headerRowIndex + 1) : nonEmpty
  const nameIndex = hasHeader ? nameColumn : 0
  const quantityIndex = hasHeader ? quantityColumn : 1
  const items = dataRows.map(row => ({ name: String(row[nameIndex] ?? '').trim(), quantity: String(row[quantityIndex] ?? '').trim() }))
    .filter(item => item.name || item.quantity)
  if (!items.length) throw new Error('No medicine entries were found beneath the column headings.')
  if (items.length > 100) throw new Error('A single order can contain up to 100 medicine rows. Split this sheet into smaller orders.')
  const incomplete = items.findIndex(item => !item.name || !item.quantity || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ./-]{0,59}$/u.test(item.quantity))
  if (incomplete >= 0) throw new Error(`Check spreadsheet row ${incomplete + (hasHeader ? headerRowIndex + 2 : 1)}: enter a medicine name and a quantity of up to 60 letters, numbers, spaces, dots, slashes, or hyphens.`)
  return items
}

export async function readMedicineOrderSheet(file) {
  if (!file || file.size > MAX_ORDER_SHEET_BYTES) throw new Error('Choose a CSV or Excel file up to 10 MB.')
  const extension = String(file.name || '').split('.').pop().toLowerCase()
  if (!['csv', 'xlsx'].includes(extension)) throw new Error('Upload a .csv or modern Excel .xlsx file.')
  const rows = extension === 'csv' ? parseCsvRows(await file.text()) : await parseXlsxRows(file)
  return toMedicineOrderRows(rows)
}

function toPronunciationRows(rows) {
  const nonEmpty = rows.filter(row => row.some(value => String(value ?? '').trim()))
  if (!nonEmpty.length) throw new Error('The pronunciation file is empty.')
  const normalizeHeading = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const header = nonEmpty[0].map(normalizeHeading)
  const termIndex = header.findIndex(value => ['term', 'word', 'name', 'medicinename', 'medicine', 'phrase'].includes(value))
  const pronunciationIndex = header.findIndex(value => ['pronunciation', 'spokenas', 'speakas', 'pronounceas', 'preferredpronunciation'].includes(value))
  const languageIndex = header.findIndex(value => ['language', 'lang', 'locale'].includes(value))
  if (termIndex < 0 || pronunciationIndex < 0) {
    throw new Error('Add “Term” and “Pronunciation” column headings. An optional “Language” column accepts English, Hindi, or Bengali.')
  }
  const entries = []
  const seen = new Set()
  for (let index = 1; index < nonEmpty.length; index++) {
    const row = nonEmpty[index]
    const term = String(row[termIndex] ?? '').trim()
    const pronunciation = String(row[pronunciationIndex] ?? '').trim()
    if (!term && !pronunciation) continue
    if (!term || !pronunciation || term.length > 100 || pronunciation.length > 120) {
      throw new Error(`Check pronunciation file row ${index + 1}: each term and pronunciation must be present and no longer than 100 and 120 characters.`)
    }
    const key = term.toLocaleLowerCase()
    if (seen.has(key)) throw new Error(`The pronunciation file contains “${term}” more than once.`)
    seen.add(key)
    const rawLanguage = String(languageIndex < 0 ? '' : row[languageIndex] ?? '').trim().toLowerCase()
    let language = 'auto'
    if (rawLanguage) {
      if (/^(hi|hindi)(-|$)/.test(rawLanguage)) language = 'hi'
      else if (/^(bn|bengali)(-|$)/.test(rawLanguage)) language = 'bn'
      else if (/^(en|english)(-|$)/.test(rawLanguage)) language = 'en'
      else throw new Error(`Check pronunciation file row ${index + 1}: Language must be English, Hindi, Bengali, or blank.`)
    }
    entries.push({ term, pronunciation, language })
    if (entries.length > 250) throw new Error('A pronunciation glossary can contain up to 250 entries.')
  }
  if (!entries.length) throw new Error('No pronunciation entries were found beneath the column headings.')
  return entries
}

export async function readPronunciationGlossary(file) {
  if (!file || file.size > MAX_ORDER_SHEET_BYTES) throw new Error('Choose a pronunciation CSV or Excel file up to 10 MB.')
  const extension = String(file.name || '').split('.').pop().toLowerCase()
  if (!['csv', 'xlsx'].includes(extension)) throw new Error('Upload a .csv or modern Excel .xlsx pronunciation file.')
  const rows = extension === 'csv' ? parseCsvRows(await file.text()) : await parseXlsxRows(file)
  return toPronunciationRows(rows)
}
