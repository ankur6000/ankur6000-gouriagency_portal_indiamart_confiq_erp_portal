import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Mic, Paperclip, Pencil, RotateCcw, Send, Sparkles, Square, Trash2, Volume2, VolumeX, X } from './icons.jsx'
import { readMedicineOrderSheet, readPronunciationGlossary } from './orderSheet.js'
import { createStatementPdf } from './statementPdf.js'
import { getStatementDownloadContext } from './statementDownloadContext.js'
import StatementPasswordDialog from './StatementPasswordDialog.jsx'
import { protectStatementPdf, statementPasswordFor, statementPasswordTypeLabel } from './statementProtection.js'
import './rova.css'

const API = '/api'
const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_ROVA_ATTACHMENTS = 5
const ORDER_SHEET_TYPE = 'application/vnd.gouriagency.order-sheet+json'
const LANGUAGE_STORAGE_KEY = 'rova-language'
const VOICE_STORAGE_KEY = 'rova-auto-speak'
const PRONUNCIATION_STORAGE_PREFIX = 'rova-pronunciation-glossary:'
const RESPONSE_PREFERENCES_STORAGE_PREFIX = 'rova-response-preferences:'
const MAX_RESPONSE_PREFERENCES_LENGTH = 1000
const LANGUAGES = ['auto', 'en', 'hi', 'bn']
async function downloadRovaAuthorizationLetter(path, token) {
  const response = await fetch(API + path, { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) throw new Error('The authorization PDF is available in your Profile tab.')
  const blob = await response.blob()
  const fileName = /filename="([^"]+)"/i.exec(response.headers.get('content-disposition') || '')?.[1] || 'Gouri-Agency-profile-authorization.pdf'
  const link = document.createElement('a')
  const objectUrl = URL.createObjectURL(blob)
  link.href = objectUrl
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000)
}
const ROVA_COPY = {
  en: {
    welcome: (name, greeting) => `${greeting} I am ROVA, your Gouri Agency workspace assistant. Ask in any language I can support, including mixed languages. I can help with your account, orders, dashboard analysis, code, and clear profile updates. Photos, holidays, and bulk-order files use their own steps.`,
    greeting: { morning: name => `Good morning${name ? `, ${name}` : ''}. I’m glad you’re here. What can I help you with today?`, evening: name => `Good evening${name ? `, ${name}` : ''}. I hope your day has gone well. What can I help you with?` },
    pronunciationTitle: 'Voice pronunciation settings',
    pronunciationUpload: 'Upload pronunciation CSV/XLSX',
    pronunciationClear: 'Clear glossary',
    pronunciationPrivacy: 'Use columns Term, Pronunciation, and optional Language (English, Hindi, or Bengali). Saved only in this browser for this client; it is not sent to ROVA’s AI. Voice quality depends on installed browser voices.',
    pronunciationCount: count => `${count} pronunciation ${count === 1 ? 'entry' : 'entries'} saved on this device.`,
    pronunciationSaved: count => `Saved ${count} pronunciation entries for this client on this device.`,
    pronunciationCleared: 'The pronunciation glossary was cleared from this device.',
    responsePreferencesTitle: 'Personalize ROVA',
    responsePreferencesLabel: 'Response preferences or corrections',
    responsePreferencesPlaceholder: 'For example: Use simple English; when I say “check,” I mean review the information, not submit it.',
    responsePreferencesPrivacy: 'Saved only in this browser and included with ROVA chat requests to personalize replies. This does not train ROVA. Do not enter passwords, OTPs, or payment details.',
    responsePreferencesSave: 'Save preferences',
    responsePreferencesClear: 'Clear',
    responsePreferencesSaved: 'Response preferences saved on this device.',
    responsePreferencesCleared: 'Response preferences cleared from this device.',
    responsePreferencesError: 'Could not save preferences in this browser. Check local storage settings.',
    responsePreferencesCount: count => `${count}/${MAX_RESPONSE_PREFERENCES_LENGTH} characters`,
    spreadsheet: (count, name) => `I read ${count} medicine row${count === 1 ? '' : 's'} from "${name}". Review the preview, then choose Review imported order to load every row into your order form. You can edit the rows there before submitting.`,
    placeOrder: 'I’ve prepared the medicine rows in your order form. Please review every item and submit the order yourself. It will then be sent to the agency for approval, and the portal will create the separate order PDF.',
    profileOpen: 'Your profile is open. Use Edit to change the available details and Save to confirm.',
    profileSaved: 'Your requested profile details were saved and reflected in your workspace.',
    addressSaved: 'Your address was updated in your client record.',
    gstVerified: 'I verified this GSTIN with the configured GST service. Review the official details below. Your profile will change only if you choose Apply.',
    gstSaved: sent => `Verified GST details were saved to your profile and admin record.${sent ? ' A confirmation email was sent.' : ''}`,
    cancelled: (id, summary) => `Order ${id} was cancelled. ${summary}`,
    payment: 'The Pay dues page is open. Choose Pay all bills or Pay one bill, select an available payment method, then review the total and fees before confirming in secure checkout. I cannot submit or authorize a payment for you.',
    reviewPayment: 'Review payment options',
    analyzeDashboardLabel: 'Analyze dashboard',
    analyzeDashboardPrompt: 'Analyze my client dashboard orders and payments: totals, outstanding balance, statuses, recent trends, and notable patterns. State the period and separate recorded facts from estimates.',
    payBillsLabel: 'Pay bills',
    payBillsPrompt: 'Help me review my outstanding order balances and open Pay dues so I can choose Pay all bills or Pay one bill, select an available payment method, review charges, and confirm checkout myself. Show recorded balances first; do not claim a payment has been made.',
    fallback: 'I am here to help. Could you tell me a little more?',
    unavailable: 'I couldn’t reach the assistant service just now. Your account and order data are unchanged. Please try again in a moment.',
    sessionExpired: 'Your client session has expired. Sign in again to continue; your message is saved in the box.',
    providerQuota: 'ROVA has temporarily reached its AI service usage limit. Your message is back in the box. Please contact the agency administrator.',
    rateLimited: seconds => `ROVA is temporarily busy. Your message is back in the composer. Wait about ${seconds} seconds, then send it again.`,
    actionFailed: 'I couldn’t complete that request. Please review the error details and try again.',
    listening: 'Listening… speak now. Your words will appear in the message box.',
    micUnsupported: 'Voice input is not supported by this browser. Try the latest Chrome or Edge.',
    micPermission: 'Microphone access was denied. Allow it in your browser’s site settings, then try again.',
    micNoSpeech: 'I did not hear speech. Try speaking closer to the microphone.',
    micUnavailable: 'No microphone is available. Check that it is connected and enabled.',
    micError: 'Voice input could not start. Check microphone access and try again.',
    micStart: 'Start voice input',
    micStop: 'Stop listening',
    speechUnsupported: 'Spoken replies are not supported by this browser.',
    speechError: 'Your browser could not play that reply. Check your device audio and try again.',
    autoSpeakOn: 'Turn automatic spoken replies off',
    autoSpeakOff: 'Turn automatic spoken replies on',
    readAloud: 'Read this reply aloud',
    stopSpeaking: 'Stop speaking',
    processing: 'ROVA is thinking',
  },
  hi: {
    welcome: (name, greeting) => `${greeting} मैं ROVA हूँ, Gouri Agency का वर्कस्पेस सहायक। आप किसी भी समर्थित भाषा या मिली-जुली भाषा में पूछ सकते हैं। मैं आपके अकाउंट, ऑर्डर, डैशबोर्ड विश्लेषण, कोड और स्पष्ट प्रोफ़ाइल अपडेट में मदद कर सकता हूँ। फ़ोटो, छुट्टियों और बल्क ऑर्डर फ़ाइलों के लिए अलग तरीके उपलब्ध हैं।`,
    greeting: { morning: name => `सुप्रभात${name ? `, ${name}` : ''}। आपका स्वागत है। आज मैं आपकी किस काम में मदद करूँ?`, evening: name => `शुभ संध्या${name ? `, ${name}` : ''}। आशा है आपका दिन अच्छा रहा। बताइए, मैं आपकी क्या मदद करूँ?` },
    pronunciationTitle: 'आवाज़ के उच्चारण की सेटिंग',
    pronunciationUpload: 'उच्चारण CSV/XLSX अपलोड करें',
    pronunciationClear: 'शब्दसूची मिटाएँ',
    pronunciationPrivacy: 'Term, Pronunciation और वैकल्पिक Language (English, Hindi या Bengali) कॉलम रखें। यह सूची केवल इस क्लाइंट के लिए इस ब्राउज़र में सहेजी जाती है; ROVA के AI को नहीं भेजी जाती। आवाज़ की गुणवत्ता डिवाइस में उपलब्ध ब्राउज़र वॉइस पर निर्भर करती है।',
    pronunciationCount: count => `इस डिवाइस पर ${count} उच्चारण प्रविष्टियाँ सहेजी गईं।`,
    pronunciationSaved: count => `इस क्लाइंट के लिए ${count} उच्चारण इस डिवाइस पर सहेजे गए।`,
    pronunciationCleared: 'इस डिवाइस से उच्चारण शब्दसूची मिटा दी गई।',
    responsePreferencesTitle: 'ROVA को अपनी पसंद के अनुसार बनाएँ',
    responsePreferencesLabel: 'जवाब की पसंद या सुधार',
    responsePreferencesPlaceholder: 'उदाहरण: सरल हिंदी में जवाब दें; “जाँचें” का अर्थ जानकारी देखना है, भुगतान करना नहीं।',
    responsePreferencesPrivacy: 'यह केवल इस ब्राउज़र में सहेजा जाता है और जवाब को आपकी पसंद के अनुसार बनाने के लिए ROVA चैट के साथ भेजा जाता है। इससे ROVA प्रशिक्षित नहीं होता। पासवर्ड, OTP या भुगतान विवरण न लिखें।',
    responsePreferencesSave: 'पसंद सहेजें',
    responsePreferencesClear: 'मिटाएँ',
    responsePreferencesSaved: 'जवाब की पसंद इस डिवाइस पर सहेजी गई।',
    responsePreferencesCleared: 'इस डिवाइस से जवाब की पसंद मिटा दी गई।',
    responsePreferencesError: 'ब्राउज़र में पसंद सहेजी नहीं जा सकी। लोकल स्टोरेज सेटिंग जाँचें।',
    responsePreferencesCount: count => `${count}/${MAX_RESPONSE_PREFERENCES_LENGTH} अक्षर`,
    spreadsheet: (count, name) => `मैंने "${name}" से दवा की ${count} पंक्तियाँ पढ़ ली हैं। ऑर्डर फ़ॉर्म में सभी पंक्तियाँ लोड करने के लिए प्रीव्यू देखें और फिर Review imported order चुनें। जमा करने से पहले आप पंक्तियों को संपादित कर सकते हैं।`,
    placeOrder: 'दवा की पंक्तियाँ आपके ऑर्डर फ़ॉर्म में तैयार हैं। कृपया हर आइटम की समीक्षा करें और ऑर्डर स्वयं जमा करें। इसके बाद वह एजेंसी की मंज़ूरी के लिए भेजा जाएगा और पोर्टल अलग ऑर्डर PDF बनाएगा।',
    profileOpen: 'आपकी प्रोफ़ाइल खुल गई है। उपलब्ध जानकारी बदलने के लिए Edit और पुष्टि के लिए Save चुनें।',
    profileSaved: 'आपकी माँगी गई प्रोफ़ाइल जानकारी सहेज दी गई है और आपके वर्कस्पेस में अपडेट कर दी गई है।',
    addressSaved: 'आपका पता क्लाइंट रिकॉर्ड में अपडेट कर दिया गया है।',
    gstVerified: 'मैंने इस GSTIN को कॉन्फ़िगर की गई GST सेवा से सत्यापित किया है। नीचे आधिकारिक विवरण देखें। आपके Apply चुनने पर ही प्रोफ़ाइल बदलेगी।',
    gstSaved: sent => `सत्यापित GST विवरण आपकी प्रोफ़ाइल और एडमिन रिकॉर्ड में सहेज दिए गए हैं।${sent ? ' पुष्टि ईमेल भेज दिया गया है।' : ''}`,
    cancelled: (id, summary) => `ऑर्डर ${id} रद्द कर दिया गया है। ${summary}`,
    payment: 'Pay dues पेज खुल गया है। सभी बिलों का भुगतान या एक बिल का भुगतान चुनें, उपलब्ध भुगतान तरीका चुनें, फिर कुल राशि और शुल्क जाँचकर सुरक्षित चेकआउट में स्वयं पुष्टि करें। मैं आपकी ओर से भुगतान सबमिट या अधिकृत नहीं करूँगा।',
    reviewPayment: 'भुगतान विकल्प देखें',
    analyzeDashboardLabel: 'डैशबोर्ड विश्लेषण',
    analyzeDashboardPrompt: 'मेरे क्लाइंट डैशबोर्ड के ऑर्डर और भुगतान का विश्लेषण करें: कुल राशि, बकाया, स्थितियाँ, हाल के रुझान और महत्वपूर्ण पैटर्न। अवधि बताएं और दर्ज तथ्यों को अनुमान से अलग रखें।',
    payBillsLabel: 'बिल का भुगतान',
    payBillsPrompt: 'मेरे बकाया ऑर्डर बिल जाँचकर Pay dues खोलें, जहाँ मैं सभी बिल या एक बिल चुनकर भुगतान का तरीका चुनूँगा और चेकआउट स्वयं पुष्टि करूँगा। पहले दर्ज बकाया बताएं; भुगतान हो जाने का दावा न करें।',
    fallback: 'मैं सहायता के लिए यहाँ हूँ। क्या आप थोड़ा और बता सकते हैं?',
    unavailable: 'अभी सहायक सेवा से संपर्क नहीं हो पाया। आपका अकाउंट और ऑर्डर डेटा सुरक्षित है। कृपया थोड़ी देर बाद फिर कोशिश करें।',
    sessionExpired: 'आपका क्लाइंट सत्र समाप्त हो गया है। जारी रखने के लिए फिर से साइन इन करें; आपका संदेश बॉक्स में सुरक्षित है।',
    providerQuota: 'ROVA की AI सेवा उपयोग सीमा अस्थायी रूप से पूरी हो गई है। आपका संदेश लिखने के बॉक्स में सुरक्षित रखा है। कृपया एजेंसी व्यवस्थापक से संपर्क करें।',
    rateLimited: seconds => `ROVA अभी व्यस्त है। आपका संदेश लिखने के बॉक्स में वापस रखा गया है। लगभग ${seconds} सेकंड प्रतीक्षा करके फिर भेजें।`,
    actionFailed: 'मैं यह अनुरोध पूरा नहीं कर पाया। कृपया त्रुटि विवरण देखें और फिर कोशिश करें।',
    listening: 'सुन रहा हूँ… बोलें। आपके शब्द संदेश बॉक्स में दिखाई देंगे।',
    micUnsupported: 'इस ब्राउज़र में आवाज़ से लिखना समर्थित नहीं है। नवीनतम Chrome या Edge आज़माएँ।',
    micPermission: 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र की साइट सेटिंग में अनुमति दें और फिर कोशिश करें।',
    micNoSpeech: 'आवाज़ सुनाई नहीं दी। माइक्रोफ़ोन के थोड़ा पास बोलकर देखें।',
    micUnavailable: 'माइक्रोफ़ोन उपलब्ध नहीं है। जाँचें कि वह जुड़ा हुआ और चालू है।',
    micError: 'आवाज़ से लिखना शुरू नहीं हो सका। माइक्रोफ़ोन की अनुमति जाँचकर फिर कोशिश करें।',
    micStart: 'आवाज़ से बोलें',
    micStop: 'सुनना रोकें',
    speechUnsupported: 'इस ब्राउज़र में बोलकर जवाब देना समर्थित नहीं है।',
    speechError: 'ब्राउज़र यह जवाब नहीं सुना सका। डिवाइस का ऑडियो जाँचकर फिर कोशिश करें।',
    autoSpeakOn: 'अपने-आप बोले जाने वाले जवाब बंद करें',
    autoSpeakOff: 'अपने-आप बोले जाने वाले जवाब चालू करें',
    readAloud: 'यह जवाब सुनें',
    stopSpeaking: 'बोलना रोकें',
    processing: 'ROVA जवाब तैयार कर रहा है…',
  },
  bn: {
    welcome: (name, greeting) => `${greeting} আমি ROVA, Gouri Agency-র ওয়ার্কস্পেস সহায়ক। সমর্থিত যে কোনও ভাষা বা মিশ্র ভাষায় প্রশ্ন করতে পারেন। আপনার অ্যাকাউন্ট, অর্ডার, ড্যাশবোর্ড বিশ্লেষণ, কোড এবং স্পষ্ট প্রোফাইল আপডেটে সাহায্য করতে পারি। ছবি, ছুটি এবং বাল্ক-অর্ডার ফাইলের জন্য আলাদা ধাপ রয়েছে।`,
    greeting: { morning: name => `সুপ্রভাত${name ? `, ${name}` : ''}। আপনাকে পেয়ে ভালো লাগছে। আজ কীভাবে আপনাকে সাহায্য করতে পারি?`, evening: name => `শুভ সন্ধ্যা${name ? `, ${name}` : ''}। আশা করি আপনার দিনটি ভালো কেটেছে। বলুন, কীভাবে সাহায্য করতে পারি?` },
    pronunciationTitle: 'কথার উচ্চারণ সেটিংস',
    pronunciationUpload: 'উচ্চারণ CSV/XLSX আপলোড করুন',
    pronunciationClear: 'শব্দতালিকা মুছুন',
    pronunciationPrivacy: 'Term, Pronunciation এবং ঐচ্ছিক Language (English, Hindi বা Bengali) কলাম দিন। এই তালিকা শুধু এই ক্লায়েন্টের জন্য এই ব্রাউজারে সেভ থাকে; ROVA-র AI-তে পাঠানো হয় না। কণ্ঠের মান ডিভাইসে থাকা ব্রাউজার ভয়েসের উপর নির্ভর করে।',
    pronunciationCount: count => `এই ডিভাইসে ${count}টি উচ্চারণ এন্ট্রি সেভ করা আছে।`,
    pronunciationSaved: count => `এই ক্লায়েন্টের জন্য ${count}টি উচ্চারণ এই ডিভাইসে সেভ হয়েছে।`,
    pronunciationCleared: 'এই ডিভাইস থেকে উচ্চারণের শব্দতালিকা মুছে দেওয়া হয়েছে।',
    responsePreferencesTitle: 'ROVA-কে নিজের পছন্দমতো সাজান',
    responsePreferencesLabel: 'উত্তরের পছন্দ বা সংশোধন',
    responsePreferencesPlaceholder: 'উদাহরণ: সহজ বাংলায় উত্তর দিন; “দেখুন” বলতে তথ্য যাচাই বোঝাই, পেমেন্ট করা নয়।',
    responsePreferencesPrivacy: 'এটি শুধু এই ব্রাউজারে সেভ থাকে এবং উত্তরকে আপনার পছন্দমতো করতে ROVA-র চ্যাটের সঙ্গে পাঠানো হয়। এতে ROVA প্রশিক্ষিত হয় না। পাসওয়ার্ড, OTP বা পেমেন্টের তথ্য দেবেন না।',
    responsePreferencesSave: 'পছন্দ সেভ করুন',
    responsePreferencesClear: 'মুছুন',
    responsePreferencesSaved: 'উত্তরের পছন্দ এই ডিভাইসে সেভ হয়েছে।',
    responsePreferencesCleared: 'এই ডিভাইস থেকে উত্তরের পছন্দ মুছে ফেলা হয়েছে।',
    responsePreferencesError: 'এই ব্রাউজারে পছন্দ সেভ করা যায়নি। লোকাল স্টোরেজ সেটিংস দেখুন।',
    responsePreferencesCount: count => `${count}/${MAX_RESPONSE_PREFERENCES_LENGTH} অক্ষর`,
    spreadsheet: (count, name) => `"${name}" থেকে ${count}টি ওষুধের সারি পড়েছি। অর্ডার ফর্মে সব সারি লোড করতে প্রিভিউ দেখুন, তারপর Review imported order বেছে নিন। জমা দেওয়ার আগে সারিগুলি সম্পাদনা করতে পারবেন।`,
    placeOrder: 'ওষুধের সারিগুলি আপনার অর্ডার ফর্মে তৈরি করা হয়েছে। অনুগ্রহ করে প্রতিটি আইটেম পর্যালোচনা করে নিজে অর্ডার জমা দিন। এরপর সেটি এজেন্সির অনুমোদনের জন্য পাঠানো হবে এবং পোর্টাল আলাদা অর্ডার PDF তৈরি করবে।',
    profileOpen: 'আপনার প্রোফাইল খোলা হয়েছে। উপলভ্য তথ্য বদলাতে Edit এবং নিশ্চিত করতে Save বেছে নিন।',
    profileSaved: 'আপনার অনুরোধ করা প্রোফাইলের তথ্য সংরক্ষণ করে ওয়ার্কস্পেসে আপডেট করা হয়েছে।',
    addressSaved: 'আপনার ঠিকানা ক্লায়েন্ট রেকর্ডে আপডেট করা হয়েছে।',
    gstVerified: 'কনফিগার করা GST পরিষেবায় আমি এই GSTIN যাচাই করেছি। নিচের সরকারি তথ্য পর্যালোচনা করুন। আপনি Apply বেছে নিলেই শুধু প্রোফাইল বদলাবে।',
    gstSaved: sent => `যাচাইকৃত GST তথ্য আপনার প্রোফাইল এবং অ্যাডমিন রেকর্ডে সংরক্ষণ করা হয়েছে।${sent ? ' একটি নিশ্চিতকরণ ইমেল পাঠানো হয়েছে।' : ''}`,
    cancelled: (id, summary) => `অর্ডার ${id} বাতিল করা হয়েছে। ${summary}`,
    payment: 'Pay dues পেজ খোলা হয়েছে। সব বিল বা একটি বিল বেছে নিন, উপলভ্য পেমেন্ট পদ্ধতি নির্বাচন করুন, তারপর মোট টাকা ও চার্জ দেখে নিরাপদ চেকআউটে নিজে নিশ্চিত করুন। আমি আপনার হয়ে পেমেন্ট জমা বা অনুমোদন করতে পারি না।',
    reviewPayment: 'পেমেন্ট বিকল্প দেখুন',
    analyzeDashboardLabel: 'ড্যাশবোর্ড বিশ্লেষণ',
    analyzeDashboardPrompt: 'আমার ক্লায়েন্ট ড্যাশবোর্ডের অর্ডার ও পেমেন্ট বিশ্লেষণ করুন: মোট, বকেয়া, অবস্থা, সাম্প্রতিক প্রবণতা এবং উল্লেখযোগ্য ধারা। সময়সীমা বলুন এবং নথিভুক্ত তথ্যকে অনুমান থেকে আলাদা করুন।',
    payBillsLabel: 'বিল পরিশোধ',
    payBillsPrompt: 'আমার বকেয়া অর্ডারের হিসাব দেখে Pay dues খুলুন, যেখানে আমি সব বিল বা একটি বিল বেছে পেমেন্ট পদ্ধতি নির্বাচন করে নিজে চেকআউট নিশ্চিত করব। আগে নথিভুক্ত বকেয়া দেখান; পেমেন্ট হয়ে গেছে বলবেন না।',
    fallback: 'আমি সাহায্য করতে প্রস্তুত। আপনি কি আরেকটু বিস্তারিত বলবেন?',
    unavailable: 'এই মুহূর্তে সহায়ক পরিষেবার সঙ্গে যোগাযোগ করা যায়নি। আপনার অ্যাকাউন্ট ও অর্ডারের তথ্য অপরিবর্তিত আছে। অনুগ্রহ করে একটু পরে আবার চেষ্টা করুন।',
    sessionExpired: 'আপনার ক্লায়েন্ট সেশনের মেয়াদ শেষ হয়েছে। চালিয়ে যেতে আবার সাইন ইন করুন; আপনার বার্তাটি লেখার ঘরে সংরক্ষিত আছে।',
    providerQuota: 'ROVA-র AI পরিষেবার ব্যবহারের সীমা সাময়িকভাবে শেষ হয়েছে। আপনার বার্তাটি লেখার ঘরে রাখা হয়েছে। অনুগ্রহ করে এজেন্সি প্রশাসকের সঙ্গে যোগাযোগ করুন।',
    rateLimited: seconds => `ROVA এখন ব্যস্ত। আপনার বার্তাটি লেখার ঘরে ফিরিয়ে রাখা হয়েছে। প্রায় ${seconds} সেকেন্ড অপেক্ষা করে আবার পাঠান।`,
    actionFailed: 'অনুরোধটি সম্পন্ন করতে পারিনি। অনুগ্রহ করে ত্রুটির বিবরণ দেখে আবার চেষ্টা করুন।',
    listening: 'শুনছি… বলুন। আপনার কথা বার্তা বাক্সে দেখা যাবে।',
    micUnsupported: 'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। Chrome বা Edge-এর সর্বশেষ সংস্করণ ব্যবহার করুন।',
    micPermission: 'মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজারের সাইট সেটিংসে অনুমতি দিয়ে আবার চেষ্টা করুন।',
    micNoSpeech: 'কোনও কথা শোনা যায়নি। মাইক্রোফোনের একটু কাছে কথা বলুন।',
    micUnavailable: 'মাইক্রোফোন পাওয়া যাচ্ছে না। সংযোগ ও সেটিং পরীক্ষা করুন।',
    micError: 'ভয়েস ইনপুট শুরু করা যায়নি। মাইক্রোফোনের অনুমতি পরীক্ষা করে আবার চেষ্টা করুন।',
    micStart: 'ভয়েস ইনপুট চালু করুন',
    micStop: 'শোনা বন্ধ করুন',
    speechUnsupported: 'এই ব্রাউজারে কথায় উত্তর দেওয়া সমর্থিত নয়।',
    speechError: 'ব্রাউজার এই উত্তরটি শোনাতে পারেনি। ডিভাইসের অডিও পরীক্ষা করে আবার চেষ্টা করুন।',
    autoSpeakOn: 'স্বয়ংক্রিয় কথ্য উত্তর বন্ধ করুন',
    autoSpeakOff: 'স্বয়ংক্রিয় কথ্য উত্তর চালু করুন',
    readAloud: 'এই উত্তরটি শুনুন',
    stopSpeaking: 'কথা বলা থামান',
    processing: 'ROVA উত্তর তৈরি করছে…',
  },
}

function getStoredLanguage() {
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return LANGUAGES.includes(stored) ? stored : 'auto'
  } catch {
    return 'auto'
  }
}

function getRovaCopy(language) {
  return ROVA_COPY[language === 'hi' || language === 'bn' ? language : 'en']
}

function getStoredAutoSpeak() {
  try {
    return window.localStorage.getItem(VOICE_STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

function getSpeechLocale(language, text = '') {
  if (language === 'hi') return 'hi-IN'
  if (language === 'bn') return 'bn-IN'
  if (language === 'en') return 'en-IN'
  if (/\p{Script=Bengali}/u.test(text)) return 'bn-IN'
  if (/\p{Script=Devanagari}/u.test(text)) return 'hi-IN'
  return typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-IN'
}

function getVoiceError(error, copy) {
  if (error === 'not-allowed' || error === 'service-not-allowed') return copy.micPermission
  if (error === 'no-speech') return copy.micNoSpeech
  if (error === 'audio-capture') return copy.micUnavailable
  return copy.micError
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('That file could not be read.'))
    reader.readAsDataURL(file)
  })
}

function getGreetingLanguage(language) {
  const browserLanguage = typeof navigator !== 'undefined' ? navigator.language?.split('-')[0] : 'en'
  return language === 'auto' ? (['hi', 'bn'].includes(browserLanguage) ? browserLanguage : 'en') : language
}

function greetingText(name, language, date = new Date()) {
  const hour = date.getHours()
  const period = hour < 12 ? 'morning' : 'evening'
  return getRovaCopy(getGreetingLanguage(language)).greeting[period](name)
}

function welcomeText(name, language, date = new Date()) {
  const greetingLanguage = getGreetingLanguage(language)
  return getRovaCopy(greetingLanguage).welcome(name, greetingText(name, greetingLanguage, date))
}

function pronunciationStorageKey(profileId) {
  return profileId ? `${PRONUNCIATION_STORAGE_PREFIX}${encodeURIComponent(profileId)}` : ''
}

function responsePreferencesStorageKey(profileId) {
  return profileId ? `${RESPONSE_PREFERENCES_STORAGE_PREFIX}${encodeURIComponent(profileId)}` : ''
}

function readStoredResponsePreferences(profileId) {
  const key = responsePreferencesStorageKey(profileId)
  if (!key) return { value: '', error: '' }
  try {
    const stored = window.localStorage.getItem(key) || ''
    return { value: stored.slice(0, MAX_RESPONSE_PREFERENCES_LENGTH), error: '' }
  } catch {
    return { value: '', error: 'Could not read response preferences from this browser.' }
  }
}

function readStoredPronunciationGlossary(profileId) {
  const key = pronunciationStorageKey(profileId)
  if (!key) return { entries: [], error: '' }
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) || '[]')
    if (!Array.isArray(stored)) throw new Error('Stored pronunciation data is invalid.')
    const entries = stored.filter(entry => entry && typeof entry.term === 'string' && typeof entry.pronunciation === 'string'
      && entry.term.trim() && entry.pronunciation.trim() && entry.term.length <= 100 && entry.pronunciation.length <= 120
      && ['auto', 'en', 'hi', 'bn'].includes(entry.language)).slice(0, 250)
    return { entries, error: '' }
  } catch {
    return { entries: [], error: 'Could not read the pronunciation list from this browser. Check local storage settings, then upload it again.' }
  }
}

function applyPronunciationGlossary(text, glossary, locale) {
  let spokenText = String(text || '')
  const language = String(locale || '').split('-')[0].toLowerCase()
  const entries = [...glossary]
    .filter(entry => entry.language === 'auto' || entry.language === language)
    .sort((left, right) => right.term.length - left.term.length)
  for (const entry of entries) {
    const escapedTerm = entry.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const startsWithWordCharacter = /^[\p{L}\p{N}]/u.test(entry.term)
    const endsWithWordCharacter = /[\p{L}\p{N}]$/u.test(entry.term)
    const pattern = `${startsWithWordCharacter ? '(?<![\\p{L}\\p{N}])' : ''}${escapedTerm}${endsWithWordCharacter ? '(?![\\p{L}\\p{N}])' : ''}`
    spokenText = spokenText.replace(new RegExp(pattern, 'giu'), entry.pronunciation)
  }
  return spokenText
}

function formatMoney(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value || 0))
}

function requestedGraphType(text, selectedGraphType) {
  const prompt = String(text || '')
  const graphIntent = /(graph|chart|pie|trend|visual|diagram|radar|hexagon|plot|\u0917\u094d\u0930\u093e\u092b|\u091a\u093e\u0930\u094d\u091f|\u0930\u0947\u0916\u093e\u091a\u093f\u0924\u094d\u0930|\u0937\u091f\u094d\u092d\u0941\u091c|\u0997\u09cd\u09b0\u09be\u09ab|\u099a\u09be\u09b0\u09cd\u099f|\u099a\u09bf\u09a4\u09cd\u09b0|\u09b7\u09a1\u09bc\u09ad\u09c1\u099c)/iu
  if (!graphIntent.test(prompt)) return ''
  if (/(hexagon|radar|\u0937\u091f\u094d\u092d\u0941\u091c|\u09b7\u09a1\u09bc\u09ad\u09c1\u099c)/iu.test(prompt)) return 'hexagon'
  if (/(overdue|outstanding|due|\u092c\u0915\u093e\u092f\u093e|\u09ac\u0995\u09c7\u09df\u09bc\u09be|\u09ac\u0995\u09c7\u09df\u09be)/iu.test(prompt)) return 'overdue'
  if (/(trend|\u0930\u0941\u091d\u093e\u0928|\u09aa\u09cd\u09b0\u09ac\u09a3\u09a4\u09be)/iu.test(prompt)) return 'trend'
  if (/(payment|billing|collection|\u092d\u0941\u0917\u0924\u093e\u0928|\u092c\u093f\u0932\u093f\u0902\u0917|\u09aa\u09c7\u09ae\u09c7\u09a8\u09cd\u099f|\u09ac\u09bf\u09b2)/iu.test(prompt)) return 'finance'
  if (/(status|order|\u0906\u0926\u0947\u0936|\u0938\u094d\u0925\u093f\u0924\u093f|\u0985\u09b0\u09cd\u09a1\u09be\u09b0|\u0985\u09ac\u09b8\u09cd\u09a5\u09be)/iu.test(prompt)) return 'status'
  return selectedGraphType || 'status'
}

function graphReply(type, language, prompt = '') {
  const replyLanguage = language === 'auto'
    ? /[\u0980-\u09ff]/u.test(prompt) ? 'bn' : /[\u0900-\u097f]/u.test(prompt) ? 'hi' : 'en'
    : language
  const labels = {
    en: {
      status: 'Here is your order-status pie chart, based on your client account.',
      overdue: 'Here is your overdue-dues pie chart, grouped by age.',
      finance: 'Here is your billing and payment chart for the last six months.',
      trend: 'Here is your six-month bill trend.',
      hexagon: 'Here is your six-part order and due-age hexagon chart.'
    },
    hi: { all: '\u092f\u0939 \u0930\u0939\u093e \u0906\u092a\u0915\u093e \u091a\u093e\u0930\u094d\u091f\u0964' },
    bn: { all: '\u098f\u0987 \u09a8\u09bf\u09a8 \u0986\u09aa\u09a8\u09be\u09b0 \u099a\u09be\u09b0\u09cd\u099f\u0964' }
  }
  return labels[replyLanguage]?.[type] || labels[replyLanguage]?.all || labels.en[type] || labels.en.status
}

function RovaMark({ small = false }) {
  return <span className={`rova-mark${small ? ' is-small' : ''}`} aria-hidden="true"><span className="rova-mark-face">🤖</span><span className="rova-mark-wave">{'\u{1F44B}'}</span></span>
}

function renderRovaInline(text, keyPrefix) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`)/g).filter(Boolean)
  return parts.map((part, index) => {
    const key = keyPrefix + '-' + index
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) return <strong key={key}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={key}>{part.slice(1, -1)}</code>
    return part
  })
}

function splitRovaTableRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
}

function RovaFormattedText({ text }) {
  const lines = String(text || '').replace(/\r/g, '').split('\n')
  const blocks = []
  let index = 0
  const isList = line => /^\s*(?:[-*\u2022]|\d+[.)])\s+/.test(line)
  const isHeading = line => /^\s*#{1,4}\s+/.test(line)
  const isTable = line => /^\s*\|.*\|\s*$/.test(line)

  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) { index++; continue }
    if (line.trimStart().startsWith(String.fromCharCode(96).repeat(3))) {
      index++
      const code = []
      while (index < lines.length && !lines[index].trimStart().startsWith(String.fromCharCode(96).repeat(3))) code.push(lines[index++])
      if (index < lines.length) index++
      blocks.push(<pre className="rova-text-code" key={'code-' + index}><code>{code.join('\n')}</code></pre>)
      continue
    }
    if (isTable(line) && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1])) {
      const headers = splitRovaTableRow(line)
      index += 2
      const rows = []
      while (index < lines.length && isTable(lines[index])) rows.push(splitRovaTableRow(lines[index++]))
      blocks.push(<div className="rova-text-table-wrap" key={'table-' + index}><table className="rova-text-table"><thead><tr>{headers.map((cell, cellIndex) => <th key={cellIndex}>{renderRovaInline(cell, 'th-' + cellIndex)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{headers.map((_, cellIndex) => <td key={cellIndex}>{renderRovaInline(row[cellIndex] || '', 'td-' + rowIndex + '-' + cellIndex)}</td>)}</tr>)}</tbody></table></div>)
      continue
    }
    if (isHeading(line)) {
      const title = line.trim().replace(/^#{1,4}\s+/, '')
      blocks.push(<h4 key={'heading-' + index}>{renderRovaInline(title, 'heading-' + index)}</h4>)
      index++
      continue
    }
    if (isList(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      const items = []
      while (index < lines.length && isList(lines[index]) && /^\s*\d+[.)]\s+/.test(lines[index]) === ordered) {
        items.push(lines[index].replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, ''))
        index++
      }
      const List = ordered ? 'ol' : 'ul'
      blocks.push(<List className="rova-text-list" key={'list-' + index}>{items.map((item, itemIndex) => <li key={itemIndex}>{renderRovaInline(item, 'list-' + index + '-' + itemIndex)}</li>)}</List>)
      continue
    }
    if (/^\s*>/.test(line)) {
      const quote = []
      while (index < lines.length && /^\s*>/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''))
      blocks.push(<blockquote key={'quote-' + index}>{renderRovaInline(quote.join(' '), 'quote-' + index)}</blockquote>)
      continue
    }
    const paragraph = [line.trim()]
    index++
    while (index < lines.length && lines[index].trim() && !lines[index].trimStart().startsWith(String.fromCharCode(96).repeat(3)) && !isList(lines[index]) && !isHeading(lines[index]) && !/^\s*>/.test(lines[index]) && !isTable(lines[index])) paragraph.push(lines[index++].trim())
    blocks.push(<p className="rova-message-text" dir="auto" key={'paragraph-' + index}>{renderRovaInline(paragraph.join(' '), 'paragraph-' + index)}</p>)
  }

  return <div className="rova-formatted-text" dir="auto">{blocks}</div>
}

export default function RovaChat({ user, orders = [], onNavigate, onPlaceOrderDraft, onProfileUpdated, onOrderUpdated, selectedGraphType = 'status', GraphComponent }) {
  const name = user?.profile?.ownerName || user?.profile?.shopName || user?.name || ''
  const [open, setOpen] = useState(false)
  const [language, setLanguage] = useState(getStoredLanguage)
  const [autoSpeak, setAutoSpeak] = useState(getStoredAutoSpeak)
  const [voiceInputSupported, setVoiceInputSupported] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(false)
  const [speechVoices, setSpeechVoices] = useState([])
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [speakingMessageId, setSpeakingMessageId] = useState('')
  const [pronunciationGlossary, setPronunciationGlossary] = useState([])
  const [pronunciationNotice, setPronunciationNotice] = useState('')
  const [responsePreferences, setResponsePreferences] = useState('')
  const [responsePreferencesDraft, setResponsePreferencesDraft] = useState('')
  const [responsePreferencesNotice, setResponsePreferencesNotice] = useState('')
  const [messages, setMessages] = useState(() => [{ id: 'welcome', role: 'assistant', text: welcomeText(name, getStoredLanguage()) }])
  const [draft, setDraft] = useState('')
  const [attachments, setAttachments] = useState([])
  const [fileBusy, setFileBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [editingMessageId, setEditingMessageId] = useState('')
  const [actionBusy, setActionBusy] = useState('')
  const [statementPasswordRequest, setStatementPasswordRequest] = useState(null)
  const [error, setError] = useState('')
  const [fileError, setFileError] = useState('')
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const fileRef = useRef(null)
  const pronunciationFileRef = useRef(null)
  const chimePlayedRef = useRef(false)
  const greetingSpokenRef = useRef(false)
  const recognitionRef = useRef(null)
  const recognitionBaseDraftRef = useRef('')
  const activeRequestRef = useRef(null)
  const statementDownloadUrlsRef = useRef(new Set())

  useEffect(() => () => {
    for (const url of statementDownloadUrlsRef.current) URL.revokeObjectURL(url)
    statementDownloadUrlsRef.current.clear()
  }, [])

  useEffect(() => {
    const request = activeRequestRef.current
    if (request) {
      request.discardOnAbort = true
      activeRequestRef.current = null
      request.controller.abort()
    }
    setMessages([{ id: 'welcome', role: 'assistant', text: welcomeText(name, language) }])
    setStatementPasswordRequest(null)
    setDraft('')
    setAttachments([])
    setEditingMessageId('')
    setBusy(false)
    setGenerating(false)
    greetingSpokenRef.current = false
  }, [user?.token])

  useEffect(() => {
    const stored = readStoredPronunciationGlossary(user?.profile?.id)
    setPronunciationGlossary(stored.entries)
    setPronunciationNotice(stored.error)
  }, [user?.profile?.id])

  useEffect(() => {
    const stored = readStoredResponsePreferences(user?.profile?.id)
    setResponsePreferences(stored.value)
    setResponsePreferencesDraft(stored.value)
    setResponsePreferencesNotice(stored.error)
  }, [user?.profile?.id])

  useEffect(() => {
    try { window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language) }
    catch { /* Language choice still applies for this session when storage is unavailable. */ }
    setMessages(previous => previous.map(message => message.id === 'welcome' ? { ...message, text: welcomeText(name, language) } : message))
  }, [language, name])

  useEffect(() => {
    try { window.localStorage.setItem(VOICE_STORAGE_KEY, String(autoSpeak)) }
    catch { /* Automatic speech still applies for this session when storage is unavailable. */ }
  }, [autoSpeak])

  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    setVoiceInputSupported(typeof Recognition === 'function')
    const canSpeak = Boolean(window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function')
    setSpeechSupported(canSpeak)
    const updateSpeechVoices = () => setSpeechVoices(window.speechSynthesis?.getVoices() || [])
    updateSpeechVoices()
    window.speechSynthesis?.addEventListener?.('voiceschanged', updateSpeechVoices)
    if (!canSpeak) setAutoSpeak(false)
    return () => {
      window.speechSynthesis?.removeEventListener?.('voiceschanged', updateSpeechVoices)
      const recognition = recognitionRef.current
      recognitionRef.current = null
      if (recognition) {
        recognition.onend = null
        recognition.onerror = null
        recognition.abort()
      }
      window.speechSynthesis?.cancel()
    }
  }, [])

  useEffect(() => {
    if (!recognitionRef.current) return
    const recognition = recognitionRef.current
    recognitionRef.current = null
    recognition.onend = null
    recognition.onerror = null
    recognition.abort()
    setListening(false)
  }, [language])

  useEffect(() => {
    if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, open, busy])

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel()
    setSpeakingMessageId('')
  }

  const speakText = (text, messageId, interrupt = true) => {
    if (!speechSupported) {
      setVoiceError(getRovaCopy(language).speechUnsupported)
      return
    }
    if (!String(text || '').trim()) return
    setVoiceError('')
    if (interrupt) window.speechSynthesis.cancel()
    const locale = getSpeechLocale(language, text)
    const languageCode = locale.split('-')[0].toLowerCase()
    const availableVoices = speechVoices.length ? speechVoices : window.speechSynthesis.getVoices()
    const voice = availableVoices.find(item => item.lang.toLowerCase() === locale.toLowerCase())
      || availableVoices.find(item => item.lang.toLowerCase().split('-')[0] === languageCode)
    const spokenText = applyPronunciationGlossary(text, pronunciationGlossary, locale)
    const utterance = new window.SpeechSynthesisUtterance(spokenText)
    utterance.lang = voice?.lang || locale
    if (voice) utterance.voice = voice
    if (languageCode === 'hi' || languageCode === 'bn') utterance.rate = 0.92
    utterance.onstart = () => setSpeakingMessageId(messageId)
    utterance.onend = () => setSpeakingMessageId('')
    utterance.onerror = event => {
      setSpeakingMessageId('')
      if (event.error !== 'canceled' && event.error !== 'interrupted') setVoiceError(getRovaCopy(language).speechError)
    }
    try {
      window.speechSynthesis.speak(utterance)
    } catch {
      setSpeakingMessageId('')
      setVoiceError(getRovaCopy(language).speechError)
    }
  }

  const stopListening = () => {
    recognitionRef.current?.stop()
  }

  const startListening = () => {
    const copy = getRovaCopy(language)
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    setVoiceError('')
    if (recognitionRef.current) return
    stopSpeaking()
    if (typeof Recognition !== 'function') {
      setVoiceError(copy.micUnsupported)
      return
    }
    const recognition = new Recognition()
    recognition.lang = getSpeechLocale(language)
    recognition.continuous = false
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognitionBaseDraftRef.current = draft.trim()
    recognition.onstart = () => setListening(true)
    recognition.onresult = event => {
      const transcript = Array.from(event.results)
        .map(result => result[0]?.transcript?.trim())
        .filter(Boolean)
        .join(' ')
      setDraft([recognitionBaseDraftRef.current, transcript].filter(Boolean).join(' '))
    }
    recognition.onerror = event => {
      setListening(false)
      setVoiceError(getVoiceError(event.error, copy))
    }
    recognition.onend = () => {
      setListening(false)
      if (recognitionRef.current === recognition) recognitionRef.current = null
    }
    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setListening(false)
      setVoiceError(copy.micError)
    }
  }

  const toggleAutoSpeak = () => {
    if (autoSpeak) {
      setAutoSpeak(false)
      stopSpeaking()
    } else if (speechSupported) {
      setVoiceError('')
      setAutoSpeak(true)
    } else {
      setVoiceError(getRovaCopy(language).speechUnsupported)
    }
  }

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

  const importPronunciationGlossary = async file => {
    setPronunciationNotice('')
    if (!file) return
    const storageKey = pronunciationStorageKey(user?.profile?.id)
    if (!storageKey) {
      setPronunciationNotice('Sign in to a client profile before saving a pronunciation list.')
      return
    }
    try {
      const entries = await readPronunciationGlossary(file)
      window.localStorage.setItem(storageKey, JSON.stringify(entries))
      setPronunciationGlossary(entries)
      setPronunciationNotice(getRovaCopy(language).pronunciationSaved(entries.length))
    } catch (uploadError) {
      setPronunciationNotice(uploadError.message || 'The pronunciation list could not be saved in this browser.')
    }
  }

  const clearPronunciationGlossary = () => {
    const storageKey = pronunciationStorageKey(user?.profile?.id)
    if (!storageKey) return
    try {
      window.localStorage.removeItem(storageKey)
      setPronunciationGlossary([])
      setPronunciationNotice(getRovaCopy(language).pronunciationCleared)
    } catch {
      setPronunciationNotice('The pronunciation list could not be cleared from this browser.')
    }
  }

  const saveResponsePreferences = () => {
    const storageKey = responsePreferencesStorageKey(user?.profile?.id)
    if (!storageKey) return
    const value = responsePreferencesDraft.trim().slice(0, MAX_RESPONSE_PREFERENCES_LENGTH)
    try {
      if (value) window.localStorage.setItem(storageKey, value)
      else window.localStorage.removeItem(storageKey)
      setResponsePreferences(value)
      setResponsePreferencesDraft(value)
      setResponsePreferencesNotice(getRovaCopy(language).responsePreferencesSaved)
    } catch {
      setResponsePreferencesNotice(getRovaCopy(language).responsePreferencesError)
    }
  }

  const clearResponsePreferences = () => {
    const storageKey = responsePreferencesStorageKey(user?.profile?.id)
    if (!storageKey) return
    try {
      window.localStorage.removeItem(storageKey)
      setResponsePreferences('')
      setResponsePreferencesDraft('')
      setResponsePreferencesNotice(getRovaCopy(language).responsePreferencesCleared)
    } catch {
      setResponsePreferencesNotice(getRovaCopy(language).responsePreferencesError)
    }
  }

  const openAssistant = () => {
    setOpen(true)
    if (!greetingSpokenRef.current) {
      greetingSpokenRef.current = true
      if (speechSupported) speakText(greetingText(name, language), 'welcome')
      else playWelcomeChime()
    } else playWelcomeChime()
    window.setTimeout(() => inputRef.current?.focus(), 80)
  }

  const chooseFiles = async fileList => {
    const selectedFiles = Array.from(fileList || [])
    if (!selectedFiles.length) return
    setFileError('')
    setFileBusy(true)
    try {
      const sheetFiles = selectedFiles.filter(file => ['csv', 'xlsx'].includes(String(file.name || '').split('.').pop().toLowerCase()))
      if (sheetFiles.length) {
        if (selectedFiles.length !== 1 || attachments.length) {
          setFileError('Upload one CSV/Excel order sheet on its own.')
          return
        }
        const file = sheetFiles[0]
        const items = await readMedicineOrderSheet(file)
        setAttachments([{ name: file.name, type: ORDER_SHEET_TYPE, items }])
        return
      }

      const nextFiles = [...attachments, ...selectedFiles]
      if (nextFiles.length > MAX_ROVA_ATTACHMENTS) {
        setFileError(`Attach up to ${MAX_ROVA_ATTACHMENTS} images at a time.`)
        return
      }
      const pdfFiles = nextFiles.filter(file => file.type === 'application/pdf')
      const imageFiles = nextFiles.filter(file => ['image/jpeg', 'image/png'].includes(file.type))
      if (pdfFiles.length > 1 || (pdfFiles.length && nextFiles.length > 1)) {
        setFileError('Upload one order-list PDF on its own, or up to five images.')
        return
      }
      if (imageFiles.length !== nextFiles.length && !pdfFiles.length) {
        setFileError('ROVA accepts JPG, PNG, or PDF files for order review.')
        return
      }
      if (imageFiles.length > MAX_ROVA_ATTACHMENTS) {
        setFileError(`Attach up to ${MAX_ROVA_ATTACHMENTS} images at a time.`)
        return
      }
      if (selectedFiles.some(file => file.size > MAX_FILE_BYTES)) {
        setFileError('Each image or PDF must be 5 MB or smaller.')
        return
      }
      const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf']
      if (selectedFiles.some(file => !allowedTypes.includes(file.type))) {
        setFileError('ROVA accepts JPG, PNG, and PDF files for order review.')
        return
      }
      const loadedFiles = await Promise.all(selectedFiles.map(async file => ({
        name: file.name,
        type: file.type,
        data: await readFileAsDataUrl(file)
      })))
      setAttachments(current => [...current, ...loadedFiles])
    } catch (readError) {
      setFileError(readError.message || 'Could not read the selected file.')
    } finally {
      setFileBusy(false)
    }
  }

  const sendMessage = async (event, presetText, options = {}) => {
    event?.preventDefault()
    if (busy || fileBusy || listening || (!draft.trim() && !attachments.length && !presetText && !options.messageId)) return
    stopSpeaking()
    setVoiceError('')
    const targetId = options.messageId || editingMessageId
    const targetIndex = targetId ? messages.findIndex(message => message.id === targetId && message.role === 'user') : -1
    const targetMessage = targetIndex >= 0 ? messages[targetIndex] : null
    const filesToSend = options.attachments !== undefined ? options.attachments : attachments
    const text = String(presetText ?? draft).trim() || (filesToSend[0]?.type === ORDER_SHEET_TYPE
      ? 'Please prepare an order from this spreadsheet: ' + filesToSend[0].name
      : filesToSend.length
        ? 'Read the attached order image(s) or PDF and prepare a reviewable order draft with every clearly readable medicine name and quantity. Do not guess missing details; ask me about unclear rows. Do not submit the order.'
        : targetMessage?.text || '')
    if (!text && !filesToSend.length) return
    const originalMessages = messages
    const baseMessages = targetMessage ? messages.slice(0, targetIndex) : messages
    const history = baseMessages.filter(message => message.id !== 'welcome').slice(-10).map(message => ({ role: message.role, content: message.text }))
    const userMessage = {
      id: targetMessage?.id || crypto.randomUUID(),
      role: 'user',
      text,
      ...(filesToSend.length ? { fileNames: filesToSend.map(file => file.name), attachments: filesToSend } : {})
    }
    setDraft('')
    setError('')
    setEditingMessageId('')
    setAttachments([])
    setMessages([...baseMessages, userMessage])
    if (filesToSend[0]?.type === ORDER_SHEET_TYPE) {
      const itemCount = filesToSend[0].items.length
      const assistantMessage = {
        id: crypto.randomUUID(), role: 'assistant',
        text: getRovaCopy(language).spreadsheet(itemCount, filesToSend[0].name),
      }
      setMessages(previous => [...previous, assistantMessage])
      onPlaceOrderDraft(filesToSend[0].items)
      onNavigate('orders')
      if (autoSpeak) speakText(assistantMessage.text, assistantMessage.id, false)
      return
    }
    const graphType = requestedGraphType(text, selectedGraphType)
    if (graphType) {
      const assistantMessage = { id: crypto.randomUUID(), role: 'assistant', text: graphReply(graphType, language, text), graphType }
      setMessages(previous => [...previous, assistantMessage])
      if (autoSpeak) speakText(assistantMessage.text, assistantMessage.id, false)
      return
    }
    setBusy(true)
    setGenerating(true)
    const processingCopy = getRovaCopy(getGreetingLanguage(language)).processing
    if (autoSpeak) speakText(processingCopy, 'processing', false)
    const request = { controller: new AbortController(), discardOnAbort: false }
    activeRequestRef.current = request
    try {
      const response = await fetch(API + '/client/rova/chat', {
        method: 'POST',
headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + user.token },
        signal: request.controller.signal,
        body: JSON.stringify({ message: text, history, files: filesToSend, language, responsePreferences })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const requestError = new Error(data.error || 'ROVA request failed (HTTP ' + response.status + '). Please check the server logs and try again.')
        requestError.status = response.status
        requestError.retryAfterSeconds = Number(data.retryAfterSeconds) || 5
        requestError.code = typeof data.code === 'string' ? data.code : ''
        throw requestError
      }
      if (activeRequestRef.current === request) {
        activeRequestRef.current = null
        setGenerating(false)
        setBusy(false)
      }
      const action = data.action && typeof data.action === 'object' ? data.action : { type: 'none' }
      const immediateProfileFields = ['shopName', 'businessType', 'ownerName', 'partnerOne', 'partnerTwo', 'email', 'mobile', 'shopAddress', 'pincode', 'city', 'state', 'country', 'drugLicenseNumber', 'drugLicenseExpiresAt']
      const hasProfileChanges = action.type === 'update_profile' && immediateProfileFields.some(field => typeof action.profileUpdates?.[field] === 'string' && action.profileUpdates[field].trim())
      const hasAddressChange = action.type === 'update_address' && typeof action.address === 'string' && action.address.trim()
      const assistantMessage = { id: crypto.randomUUID(), role: 'assistant', text: data.reply || getRovaCopy(language).fallback, action, successReply: typeof data.successReply === 'string' ? data.successReply : '' }
      const hasOrderDraft = action.type === 'place_order' && Array.isArray(action.items) && action.items.some(item => String(item?.name || '').trim() && String(item?.quantity || '').trim())
      if (hasProfileChanges || hasAddressChange) {
        setMessages(previous => [...previous, { ...assistantMessage, action: null }])
        await handleAction(assistantMessage, action, data.successReply)
      } else if (action.type === 'download_statement') {
        setMessages(previous => [...previous, { ...assistantMessage, action: null }])
        setStatementPasswordRequest({ message: assistantMessage, action, successReply: data.successReply })
      } else if (hasOrderDraft) {
        setMessages(previous => [...previous, { ...assistantMessage, action: null }])
        onPlaceOrderDraft(action.items, assistantMessage.text)
        onNavigate('orders')
        if (autoSpeak) speakText(assistantMessage.text, assistantMessage.id, false)
      } else {
        setMessages(previous => [...previous, assistantMessage])
        if (autoSpeak) speakText(assistantMessage.text, assistantMessage.id, false)
      }
    } catch (sendError) {
      if (sendError.name === 'AbortError') {
        if (!request.discardOnAbort) {
          setMessages(originalMessages)
          setDraft(current => current || text)
          if (filesToSend.length) setAttachments(current => current.length ? current : filesToSend)
          setEditingMessageId(targetMessage?.id || '')
        }
      } else {
        const responseText = sendError.code === 'provider_quota'
          ? getRovaCopy(language).providerQuota
          : sendError.status === 401
            ? getRovaCopy(language).sessionExpired
            : sendError.status === 429
              ? getRovaCopy(language).rateLimited(sendError.retryAfterSeconds)
              : getRovaCopy(language).unavailable
        setMessages(targetMessage ? [...originalMessages, {
          id: crypto.randomUUID(), role: 'assistant',
          text: responseText
        }] : [...originalMessages.filter(message => message.id !== userMessage.id), {
          id: crypto.randomUUID(), role: 'assistant',
          text: responseText
        }])
        setDraft(current => current || text)
        if (filesToSend.length) setAttachments(current => current.length ? current : filesToSend)
        setEditingMessageId(targetMessage?.id || '')
        setError(sendError.code === 'provider_quota' || sendError.status === 429 || sendError.status === 401 ? '' : sendError.message)
      }
    } finally {
      if (activeRequestRef.current === request) {
        activeRequestRef.current = null
        setBusy(false)
        setGenerating(false)
      }
    }
  }

  const stopGeneration = () => {
    const request = activeRequestRef.current
    if (!request) return
    request.controller.abort()
  }

  const editMessage = message => {
    if (busy || actionBusy) return
    setEditingMessageId(message.id)
    setDraft(message.text)
    setAttachments(message.attachments || [])
    setError('')
    inputRef.current?.focus()
  }

  const cancelEdit = () => {
    setEditingMessageId('')
    setDraft('')
    setAttachments([])
  }

  const clearChat = () => {
    if (actionBusy || !window.confirm('Delete this chat history? This only clears the messages in this ROVA window.')) return
    const request = activeRequestRef.current
    if (request) {
      request.discardOnAbort = true
      activeRequestRef.current = null
      request.controller.abort()
    }
    stopListening()
    stopSpeaking()
    for (const url of statementDownloadUrlsRef.current) URL.revokeObjectURL(url)
    statementDownloadUrlsRef.current.clear()
    const initialMessage = { id: 'welcome', role: 'assistant', text: welcomeText(name, language) }
    setMessages([initialMessage])
    setDraft('')
    setAttachments([])
    setEditingMessageId('')
    setBusy(false)
    setGenerating(false)
    setError('')
    setFileError('')
  }

  const appendAssistant = text => {
    const assistantMessage = { id: crypto.randomUUID(), role: 'assistant', text }
    setMessages(previous => [...previous, assistantMessage])
    if (autoSpeak) speakText(text, assistantMessage.id, false)
  }

  const handleAction = async (message, action, successReply = '') => {
    if (!action || action.type === 'none') return
    const actionKey = `${message.id}:${action.type}`
    if (actionBusy) return
    setActionBusy(actionKey)
    setError('')
    try {
      if (action.type === 'download_statement') {
        const fromDate = String(action.fromDate || '').trim()
        const toDate = String(action.toDate || '').trim()
        const isDateKey = value => { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(`${value}T00:00:00.000Z`); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value }
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
        if (!isDateKey(fromDate) || !isDateKey(toDate) || fromDate > toDate || toDate > today) throw new Error('Please ask ROVA for a clear statement period using dates in India Standard Time.')
        if (!user?.profile?.id) throw new Error('Sign in to your client profile before downloading a statement.')
        const downloadContext = await getStatementDownloadContext({ token: user.token })
        const generatedAt = new Date()
        const plainPdf = createStatementPdf({ profile: user.profile, orders, fromDate, toDate, generatedAt, downloadContext })
        const password = statementPasswordFor(user.profile, action.passwordType)
        const blob = await protectStatementPdf(plainPdf, password)
        const safeShopName = String(user.profile.shopName || 'Client').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'Client'
        const fileName = `${safeShopName}-statement-${fromDate}-to-${toDate}.pdf`
        const objectUrl = URL.createObjectURL(blob)
        statementDownloadUrlsRef.current.add(objectUrl)
        const link = document.createElement('a')
        link.href = objectUrl
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        link.remove()
        const passwordHint = `Open the encrypted PDF with your ${statementPasswordTypeLabel(action.passwordType)} (${action.passwordType === 'mobile' ? 'digits only' : action.passwordType === 'email' ? 'lowercase' : 'uppercase, no spaces'}).`
        const confirmation = `${successReply ? successReply + ' ' : ''}Your account statement for ${fromDate} to ${toDate} is encrypted and downloading. ${passwordHint}`
        setMessages(previous => previous.map(item => item.id === message.id ? { ...item, text: confirmation, statementDownload: { url: objectUrl, fileName } } : item))
        if (autoSpeak) speakText(confirmation, message.id, false)
      } else if (action.type === 'place_order') {
        const items = Array.isArray(action.items) ? action.items.filter(item => String(item?.name || '').trim() && String(item?.quantity || '').trim()).slice(0, 100).map(item => ({ name: String(item.name).trim(), quantity: String(item.quantity).trim() })) : []
        if (!items.length) throw new Error('I need a medicine name and quantity first. Add both in a message, then ask me to prepare the order.')
        onPlaceOrderDraft(items)
        onNavigate('orders')
        appendAssistant(successReply || getRovaCopy(language).placeOrder)
      } else if (action.type === 'update_profile') {
        const allowedFields = ['shopName', 'businessType', 'ownerName', 'partnerOne', 'partnerTwo', 'email', 'mobile', 'shopAddress', 'pincode', 'city', 'state', 'country', 'drugLicenseNumber', 'drugLicenseExpiresAt']
        const profileUpdates = action.profileUpdates && typeof action.profileUpdates === 'object' ? Object.fromEntries(Object.entries(action.profileUpdates).filter(([key, value]) => allowedFields.includes(key) && typeof value === 'string' && value.trim()).map(([key, value]) => [key, value.trim()])) : {}
        if (Object.keys(profileUpdates).length) {
          const response = await fetch(`${API}/profile`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ ...profileUpdates, source: 'rova', profileUpdateAuthorization: action.profileUpdateAuthorization }) })
          const data = await response.json().catch(() => ({}))
          if (!response.ok) throw new Error(data.error || 'The profile update was not accepted.')
          onProfileUpdated(data.profile)
          if (data.authorizationLetter?.downloadUrl) await downloadRovaAuthorizationLetter(data.authorizationLetter.downloadUrl, user.token).catch(() => {})
          appendAssistant(successReply || getRovaCopy(language).profileSaved)
        } else {
          onNavigate('profile')
          appendAssistant(getRovaCopy(language).profileOpen)
        }
      } else if (action.type === 'update_address') {
        const address = String(action.address || '').trim()
        if (!address) throw new Error('Please include the complete new shop address so I can show it for confirmation.')
        const profileUpdates = { shopAddress: address }
        for (const key of ['pincode', 'city', 'state', 'country']) if (typeof action[key] === 'string' && action[key].trim()) profileUpdates[key] = action[key].trim()
        const response = await fetch(`${API}/profile`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ ...profileUpdates, source: 'rova', profileUpdateAuthorization: action.profileUpdateAuthorization }) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'The address update was not accepted.')
        onProfileUpdated(data.profile)
        if (data.authorizationLetter?.downloadUrl) await downloadRovaAuthorizationLetter(data.authorizationLetter.downloadUrl, user.token).catch(() => {})
        appendAssistant(successReply || getRovaCopy(language).addressSaved)
      } else if (action.type === 'verify_gst') {
        const gstin = String(action.gstin || '').toUpperCase().replace(/\s+/g, '')
        if (!gstin) throw new Error('Send me the GSTIN you want checked.')
        const response = await fetch(`${API}/gst/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gstin }) })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data.verified) throw new Error(data.error || 'GST could not be verified automatically. You can still update ordinary editable profile fields manually.')
        const currentGstin = String(user?.profile?.gstNumber || '').replace(/\s+/g, '').toUpperCase()
        const assistantMessage = {
          id: crypto.randomUUID(), role: 'assistant',
          text: getRovaCopy(language).gstVerified,
          action: { type: 'update_verified_gst', gstin, proof: data.proof, registeredName: data.registeredName, address: data.address, pincode: data.pincode, city: data.city, state: data.state, country: data.country }
        }
        setMessages(previous => [...previous, assistantMessage])
        if (autoSpeak) speakText(assistantMessage.text, assistantMessage.id, false)
      } else if (action.type === 'update_verified_gst') {
        const response = await fetch(`${API}/client/profile/verified-gst`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
          body: JSON.stringify({ gstin: action.gstin, proof: action.proof })
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'GST was verified, but the profile could not be updated.')
        onProfileUpdated(data.profile)
        appendAssistant(getRovaCopy(language).gstSaved(data.emailStatus === 'sent'))
      } else if (action.type === 'cancel_order') {
        const orderId = String(action.orderId || '').trim().toUpperCase()
        const order = orders.find(item => String(item.id || '').toUpperCase() === orderId)
        if (!order) throw new Error('I couldn’t match that order to your signed-in account. Check the order number and try again.')
        const response = await fetch(`${API}/client/orders/${encodeURIComponent(order.id)}/cancel`, { method: 'POST', headers: { Authorization: `Bearer ${user.token}` } })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'This order cannot be cancelled from the client portal.')
        onOrderUpdated(data.order)
        onNavigate('cancelled-orders')
        appendAssistant(successReply || getRovaCopy(language).cancelled(order.id, data.refundSummary || 'Any eligible refund will be reconciled by the payment provider and shown in your refund history.'))
      } else if (action.type === 'pay_order') {
        if (action.orderId) {
          const order = orders.find(item => String(item.id || '').toUpperCase() === String(action.orderId).toUpperCase())
          if (!order) throw new Error('I couldn’t match that order to your signed-in account. Check the order number and try again.')
          if (order.status === 'Cancelled' || Math.max(0, (Number(order.amountDue) || 0) - (Number(order.amountPaid) || 0)) <= 0) {
            throw new Error('That order has no recorded payable balance. Check the Pay dues section for other available bills.')
          }
        }
        onNavigate('pay-dues')
        appendAssistant(successReply || getRovaCopy(language).payment)
      }
    } catch (actionError) {
      setError(actionError.message || 'That request could not be completed.')
      appendAssistant(getRovaCopy(language).actionFailed)
    } finally { setActionBusy('') }
  }

  const actionLabel = action => action?.type === 'update_profile' && !Object.values(action.profileUpdates || {}).some(Boolean) ? 'Open profile' : action?.type === 'place_order' && action?.source === 'spreadsheet' ? 'Review imported order' : action?.type === 'pay_order' ? getRovaCopy(language).reviewPayment : ({ place_order: 'Review order draft', update_profile: 'Confirm profile update', update_address: 'Confirm address update', verify_gst: 'Verify GST', update_verified_gst: 'Apply verified GST details', cancel_order: 'Confirm cancellation' }[action?.type] || '')
  const renderAction = message => {
    const action = message.action
    if (!action || action.type === 'none') return null
    const actionKey = `${message.id}:${action.type}`
    const order = action.orderId ? orders.find(item => String(item.id || '').toUpperCase() === String(action.orderId).toUpperCase()) : null
    const items = Array.isArray(action.items) ? action.items.filter(item => item?.name && item?.quantity).slice(0, 100) : []
    const orderOutstanding = order ? Math.max(0, (Number(order.amountDue) || 0) - (Number(order.amountPaid) || 0)) : 0
    const disabled = Boolean(actionBusy)
    return <div className="rova-action-card">
      {action.type === 'place_order' && <><strong>{action.source === 'spreadsheet' ? 'Imported order' : 'Order draft'}</strong><ul>{items.map((item, index) => <li key={`${item.name}-${index}`}>{item.name} <span>· {item.quantity}</span></li>)}</ul><small>ROVA prepares the rows. Review and submit the order for agency approval; payment is handled separately after approval.</small></>}
      {action.type === 'update_profile' && <><strong>Profile update</strong>{action.profileUpdates && Object.entries(action.profileUpdates).filter(([, value]) => value).length ? <dl className="rova-change-list">{Object.entries(action.profileUpdates).filter(([, value]) => value).map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, ' $1').replace(/^./, letter => letter.toUpperCase())}</dt><dd>{value}</dd></div>)}</dl> : <p>Open your profile to review and edit your details.</p>}</>}
      {action.type === 'update_address' && <><strong>Address update</strong><p>{[action.address, action.city, action.state, action.pincode, action.country].filter(Boolean).join(', ') || 'Complete shop address was not recognized.'}</p><small>Confirm to save this address to your profile.</small></>}
      {action.type === 'verify_gst' && <><strong>GST verification</strong><p>ROVA will check this GSTIN with the configured verification service. Your profile will not change unless you review and confirm the verified details.</p></>}
      {action.type === 'update_verified_gst' && <><strong>Apply verified GST details?</strong><dl className="rova-change-list"><div><dt>GST number</dt><dd>{action.gstin}</dd></div><div><dt>Registered name</dt><dd>{action.registeredName}</dd></div><div><dt>Registered address</dt><dd>{[action.address, action.city, action.state, action.pincode, action.country].filter(Boolean).join(', ')}</dd></div></dl><small>This replaces the GST number and registered name/address on this profile. Existing orders keep their original record.</small></>}
      {action.type === 'cancel_order' && <><strong>Cancel {order?.id || action.orderId || 'order'}?</strong><p>{order ? `${order.status} · ${formatMoney(order.amountPaid)} paid · ${formatMoney(Math.max(0, Number(order.amountDue || 0) - Number(order.amountPaid || 0)))} balance` : 'The order number must match a bill in your account.'}</p><small>Confirming will submit cancellation through the portal; any eligible refund follows the payment provider’s process.</small></>}
      {action.type === 'pay_order' && <><strong>{order ? `Payment for ${order.id}` : 'Payment options'}</strong><p>{order ? `${order.status} · Recorded balance ${formatMoney(orderOutstanding)}` : 'Choose Pay all bills or Pay one bill on the Pay dues page.'}</p><small>Select an available payment method there, review the bill, total, and fees, then confirm in secure checkout. ROVA cannot submit payment for you.</small></>}
      <button type="button" className="rova-action-button" disabled={disabled || (action.type === 'cancel_order' && !order) || (action.type === 'place_order' && !items.length) || (action.type === 'pay_order' && action.orderId && (!order || order.status === 'Cancelled' || orderOutstanding <= 0))} onClick={() => handleAction(message, action, message.successReply)}>{actionBusy === actionKey ? 'Working…' : actionLabel(action)} <ArrowUpRight size={14}/></button>
    </div>
  }

  return <div className="rova-widget">
    {statementPasswordRequest && <StatementPasswordDialog profile={user?.profile} action="pdf" language={getGreetingLanguage(language)} onCancel={() => { const request = statementPasswordRequest; setStatementPasswordRequest(null); setMessages(previous => previous.map(message => message.id === request.message.id ? { ...message, text: 'Statement download cancelled. No file was created.' } : message)) }} onConfirm={passwordType => { const request = statementPasswordRequest; setStatementPasswordRequest(null); if (request) void handleAction(request.message, { ...request.action, passwordType }, request.successReply) }}/> }
    {open && <section className="rova-panel" aria-label="ROVA client assistant" aria-live="polite">
      <header className="rova-header"><div className="rova-header-brand"><RovaMark small/><div><strong>ROVA</strong><span>Gouri Agency assistant</span></div></div><div className="rova-header-tools"><label className="rova-language-label"><span className="sr-only">ROVA response language</span><select className="rova-language-select" value={language} disabled={listening || busy} onChange={event => setLanguage(LANGUAGES.includes(event.target.value) ? event.target.value : 'auto')} aria-label="ROVA response language"><option value="auto">Auto</option><option value="en">English</option><option value="hi">हिन्दी</option><option value="bn">বাংলা</option></select></label><button type="button" className={`rova-voice-toggle${autoSpeak ? ' is-active' : ''}`} onClick={toggleAutoSpeak} disabled={!speechSupported} aria-label={autoSpeak ? getRovaCopy(language).autoSpeakOn : getRovaCopy(language).autoSpeakOff} title={speechSupported ? (autoSpeak ? getRovaCopy(language).autoSpeakOn : getRovaCopy(language).autoSpeakOff) : getRovaCopy(language).speechUnsupported} aria-pressed={autoSpeak}>{autoSpeak ? <Volume2 size={16}/> : <VolumeX size={16}/>}</button><span className="rova-online"><i/>ONLINE</span><button type="button" className="rova-clear-chat" onClick={clearChat} disabled={Boolean(actionBusy)} aria-label="Delete chat" title="Delete chat"><Trash2 size={15}/></button><button type="button" className="rova-close" onClick={() => { stopListening(); stopSpeaking(); setOpen(false) }} aria-label="Close ROVA"><X size={18}/></button></div></header>
      <div className="rova-privacy-note"><Sparkles size={13}/> Your account summary, messages, and attached images or PDF content are sent to ROVA’s AI service for analysis. Its AI service provider may retain inference data for up to 30 days for reliability and abuse monitoring. Voice input uses your browser’s speech-recognition service; its provider may process audio. ROVA receives the resulting transcript.</div>
      <div className="rova-messages" ref={listRef} aria-live="polite">
        {messages.map(message => <article className={'rova-message ' + message.role} key={message.id}>
          {message.role === 'assistant' && <RovaMark small/>}
          <div className={'rova-message-stack ' + (message.role === 'user' ? 'is-user' : '')}>
            <div className="rova-message-content">{message.role === 'assistant' ? <RovaFormattedText text={message.text}/> : <p className="rova-message-text" dir="auto">{message.text}</p>}{(message.fileNames || (message.fileName ? [message.fileName] : [])).map((fileName, index) => <small className="rova-file-chip" key={`${fileName}-${index}`}><Paperclip size={11}/> {fileName}</small>)}{message.statementDownload && <a className="rova-statement-download" href={message.statementDownload.url} download={message.statementDownload.fileName}>Download statement PDF</a>}{message.graphType && GraphComponent && <div className="rova-graph-result"><GraphComponent orders={orders} type={message.graphType}/></div>}{renderAction(message)}<div className="rova-message-meta"><time>{message.role === 'assistant' ? 'ROVA' : 'YOU'}</time>{message.role === 'assistant' && speechSupported && <button type="button" className={'rova-speech-button' + (speakingMessageId === message.id ? ' is-speaking' : '')} onClick={() => speakingMessageId === message.id ? stopSpeaking() : speakText(message.text, message.id)} aria-label={speakingMessageId === message.id ? getRovaCopy(language).stopSpeaking : getRovaCopy(language).readAloud} title={speakingMessageId === message.id ? getRovaCopy(language).stopSpeaking : getRovaCopy(language).readAloud}>{speakingMessageId === message.id ? <Square size={13}/> : <Volume2 size={15}/>}</button>}</div></div>
            {message.role === 'user' && message.id !== 'welcome' && !busy && !actionBusy && <div className="rova-message-actions"><button type="button" onClick={() => editMessage(message)} aria-label="Edit message" title="Edit message"><Pencil size={12}/> Edit</button><button type="button" onClick={event => sendMessage(event, message.text, { messageId: message.id, attachments: message.attachments || [] })} aria-label="Retry message" title="Retry message"><RotateCcw size={12}/> Retry</button></div>}
          </div>
        </article>)}
        {busy && <div className="rova-typing" role="status"><RovaMark small/><span><i/><i/><i/></span><small>{getRovaCopy(getGreetingLanguage(language)).processing}</small></div>}
      </div>
      <div className="rova-quick-prompts"><button type="button" disabled={listening} onClick={event => sendMessage(event, getRovaCopy(language).analyzeDashboardPrompt)}>{getRovaCopy(language).analyzeDashboardLabel}</button><button type="button" disabled={listening} onClick={event => sendMessage(event, getRovaCopy(language).payBillsPrompt)}>{getRovaCopy(language).payBillsLabel}</button><button type="button" disabled={listening} onClick={event => sendMessage(event, 'Help me prepare a new order.')}>New order</button><button type="button" disabled={listening} onClick={event => sendMessage(event, 'Help me update my profile.')}>My profile</button></div>
      <details className="rova-pronunciation-settings"><summary>{getRovaCopy(language).pronunciationTitle}</summary><div className="rova-pronunciation-content"><input ref={pronunciationFileRef} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={event => { importPronunciationGlossary(event.currentTarget.files?.[0]); event.currentTarget.value = '' }}/><button type="button" className="rova-pronunciation-upload" disabled={!user?.profile?.id} onClick={() => pronunciationFileRef.current?.click()}>{getRovaCopy(language).pronunciationUpload}</button>{(pronunciationGlossary.length > 0 || pronunciationNotice) && <button type="button" className="rova-pronunciation-clear" disabled={!user?.profile?.id} onClick={clearPronunciationGlossary}>{getRovaCopy(language).pronunciationClear}</button>}<small>{getRovaCopy(language).pronunciationPrivacy}</small><small>{getRovaCopy(language).pronunciationCount(pronunciationGlossary.length)}</small>{pronunciationNotice && <small className="rova-pronunciation-notice" role="status">{pronunciationNotice}</small>}</div></details>
      <details className="rova-personalization-settings"><summary>{getRovaCopy(language).responsePreferencesTitle}</summary><div className="rova-personalization-content"><label htmlFor="rova-response-preferences">{getRovaCopy(language).responsePreferencesLabel}</label><textarea id="rova-response-preferences" value={responsePreferencesDraft} maxLength={MAX_RESPONSE_PREFERENCES_LENGTH} onChange={event => { setResponsePreferencesDraft(event.target.value); setResponsePreferencesNotice('') }} placeholder={getRovaCopy(language).responsePreferencesPlaceholder} disabled={!user?.profile?.id}/><small>{getRovaCopy(language).responsePreferencesPrivacy}</small><small>{getRovaCopy(language).responsePreferencesCount(responsePreferencesDraft.length)}</small><div className="rova-personalization-actions"><button type="button" className="rova-pronunciation-upload" disabled={!user?.profile?.id || responsePreferencesDraft === responsePreferences} onClick={saveResponsePreferences}>{getRovaCopy(language).responsePreferencesSave}</button><button type="button" className="rova-pronunciation-clear" disabled={!user?.profile?.id || (!responsePreferences && !responsePreferencesDraft)} onClick={clearResponsePreferences}>{getRovaCopy(language).responsePreferencesClear}</button></div>{responsePreferencesNotice && <small className="rova-pronunciation-notice" role="status">{responsePreferencesNotice}</small>}</div></details>
      {error && <p className="rova-error" role="alert">{error}</p>}
      {fileError && <p className="rova-error" role="alert">{fileError}</p>}
      {listening && <p className="rova-voice-status" role="status">{getRovaCopy(language).listening}</p>}
      {voiceError && <p className="rova-error" role="alert">{voiceError}</p>}
      <form className="rova-composer" onSubmit={sendMessage}>
        {editingMessageId && <div className="rova-editing-banner"><span>Editing your message. Sending will replace it and rerun ROVA.</span><button type="button" onClick={cancelEdit} aria-label="Cancel edit">Cancel</button></div>}
        {fileBusy && <small className="rova-upload-status" role="status">Reading selected files…</small>}
        {attachments.length > 0 && <div className="rova-attachments-preview">{attachments.map((file, index) => <div className="rova-attachment-preview" key={`${file.name}-${index}`}><span>📎 {file.name}</span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachments(current => current.filter((_, fileIndex) => fileIndex !== index))}><X size={13}/></button></div>)}</div>}
        <div className="rova-composer-row"><input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.pdf,.csv,.xlsx,image/jpeg,image/png,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple hidden onChange={event => { chooseFiles(event.currentTarget.files); event.currentTarget.value = '' }}/><button type="button" className="rova-attach" aria-label="Attach up to five order images or one PDF, CSV, or Excel sheet" title="Attach up to five JPG/PNG images, or one PDF, CSV, or Excel order sheet" disabled={busy || fileBusy} onClick={() => fileRef.current?.click()}><Paperclip size={17}/></button><input ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} maxLength={4000} disabled={busy} placeholder={listening ? getRovaCopy(language).listening : 'Ask ROVA anything…'} aria-label="Message ROVA"/><button type="button" className={`rova-mic${listening ? ' is-listening' : ''}`} disabled={busy} onClick={listening ? stopListening : startListening} aria-label={listening ? getRovaCopy(language).micStop : getRovaCopy(language).micStart} title={voiceInputSupported ? (listening ? getRovaCopy(language).micStop : getRovaCopy(language).micStart) : getRovaCopy(language).micUnsupported} aria-pressed={listening}>{listening ? <Square size={15}/> : <Mic size={17}/>}</button>{generating ? <button type="button" className="rova-stop" onClick={stopGeneration} aria-label="Stop ROVA response" title="Stop response"><Square size={13}/> Stop</button> : <button className="rova-send" type="submit" disabled={busy || fileBusy || listening || (!draft.trim() && !attachments.length)} aria-label="Send message"><Send size={16}/></button>}</div>
      </form>
      <small className="rova-footer-note">AI can make mistakes. ROVA does not give medical advice or approve orders.</small>
    </section>}
    {!open && <button type="button" className="rova-launcher" onClick={openAssistant} aria-label="Open ROVA assistant"><RovaMark/><span>Ask ROVA</span><i className="rova-launcher-spark"><Sparkles size={15}/></i></button>}
  </div>
}
