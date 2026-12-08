import React, { useEffect, useState } from "react"
import { ArrowRight, LockKeyhole, ShieldCheck, X } from "./icons.jsx"
import { statementPasswordChoices } from "./statementProtection.js"
import "./statementPasswordDialog.css"

const COPY = {
  en: { title: "Protect your statement", intro: "Choose one registered detail as the password for this encrypted file.", pdf: "Password-protected PDF statement", excel: "Password-protected Excel statement", email: "Password-protected PDF attachment", mobile: "Registered mobile · digits only", emailType: "Registered email · lowercase", gst: "Registered GSTIN · uppercase, no spaces", disclaimer: "When opening the file, enter the selected registered value exactly in the format shown. The password is not included in the file name or email. Share it only with an authorized recipient; anyone who knows this value can open the statement.", cancel: "Cancel", confirm: "Continue", missing: "No registered mobile, email, or GSTIN is available for this profile. Update the profile before downloading.", emailNote: "The protected PDF will be sent to the registered email address. The email will identify which kind of registered detail to use, but it will not reveal the value." },
  hi: { title: "स्टेटमेंट सुरक्षित करें", intro: "इस एन्क्रिप्टेड फ़ाइल के पासवर्ड के लिए एक पंजीकृत विवरण चुनें।", pdf: "पासवर्ड-सुरक्षित PDF स्टेटमेंट", excel: "पासवर्ड-सुरक्षित Excel स्टेटमेंट", email: "पासवर्ड-सुरक्षित PDF अटैचमेंट", mobile: "पंजीकृत मोबाइल · केवल अंक", emailType: "पंजीकृत ईमेल · छोटे अक्षर", gst: "पंजीकृत GSTIN · बड़े अक्षर, बिना स्पेस", disclaimer: "फ़ाइल खोलते समय चुना गया पंजीकृत विवरण बिल्कुल इसी फ़ॉर्मेट में डालें। पासवर्ड फ़ाइल नाम या ईमेल में नहीं होगा। इसे केवल अधिकृत व्यक्ति से साझा करें।", cancel: "रद्द करें", confirm: "आगे बढ़ें", missing: "इस प्रोफ़ाइल में पासवर्ड के लिए मोबाइल, ईमेल या GSTIN उपलब्ध नहीं है।", emailNote: "सुरक्षित PDF पंजीकृत ईमेल पर भेजा जाएगा। ईमेल में पासवर्ड का प्रकार बताया जाएगा, वास्तविक मान नहीं।" },
  bn: { title: "স্টেটমেন্ট সুরক্ষিত করুন", intro: "এনক্রিপ্ট করা ফাইলের পাসওয়ার্ড হিসেবে একটি নিবন্ধিত তথ্য বেছে নিন।", pdf: "পাসওয়ার্ড-সুরক্ষিত PDF স্টেটমেন্ট", excel: "পাসওয়ার্ড-সুরক্ষিত Excel স্টেটমেন্ট", email: "পাসওয়ার্ড-সুরক্ষিত PDF সংযুক্তি", mobile: "নিবন্ধিত মোবাইল · শুধু সংখ্যা", emailType: "নিবন্ধিত ইমেল · ছোট হাতের অক্ষর", gst: "নিবন্ধিত GSTIN · বড় হাতের অক্ষর, স্পেস ছাড়া", disclaimer: "ফাইল খোলার সময় নির্বাচিত নিবন্ধিত তথ্যটি দেখানো ফরম্যাটে হুবহু লিখুন। পাসওয়ার্ড ফাইলের নাম বা ইমেলে থাকবে না। এটি কেবল অনুমোদিত ব্যক্তির সঙ্গে ভাগ করুন।", cancel: "বাতিল", confirm: "চালিয়ে যান", missing: "এই প্রোফাইলে পাসওয়ার্ডের জন্য নিবন্ধিত মোবাইল, ইমেল বা GSTIN নেই।", emailNote: "সুরক্ষিত PDF নিবন্ধিত ইমেলে পাঠানো হবে। ইমেলে পাসওয়ার্ডের ধরন বলা হবে, প্রকৃত মান নয়।" }
}

export default function StatementPasswordDialog({ profile, action = "pdf", language = "en", onCancel, onConfirm, busy = false }) {
  const copy = COPY[language] || COPY.en
  const choices = statementPasswordChoices(profile)
  const choiceTypes = choices.map(choice => choice.type).join("|")
  const [selected, setSelected] = useState(choices[0]?.type || "")
  useEffect(() => {
    if (!choices.some(choice => choice.type === selected)) setSelected(choices[0]?.type || "")
  }, [profile?.id, choiceTypes])
  const actionTitle = action === "excel" ? copy.excel : action === "email" ? copy.email : copy.pdf
  const label = type => type === "mobile" ? copy.mobile : type === "email" ? copy.emailType : copy.gst
  return <div className="statement-password-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onCancel() }}>
    <section className="statement-password-dialog" role="dialog" aria-modal="true" aria-labelledby="statement-password-title" aria-describedby="statement-password-disclaimer">
      <header className="statement-password-header"><span className="statement-password-icon"><LockKeyhole size={19}/></span><div><span className="eyebrow">CONFIDENTIAL ACCOUNT RECORD</span><h2 id="statement-password-title">{copy.title}</h2></div><button type="button" onClick={onCancel} disabled={busy} aria-label="Close"><X size={18}/></button></header>
      <div className="statement-password-content"><p className="statement-password-intro">{actionTitle}. {copy.intro}</p>
        {choices.length ? <fieldset className="statement-password-options"><legend>Choose password format</legend>{choices.map(choice => <label className={selected === choice.type ? "selected" : ""} key={choice.type}><input type="radio" name="statement-password-type" value={choice.type} checked={selected === choice.type} onChange={() => setSelected(choice.type)} disabled={busy}/><span><strong>{label(choice.type)}</strong><small>{choice.masked}</small></span></label>)}</fieldset> : <p className="statement-password-error" role="alert">{copy.missing}</p>}
        <div className="statement-password-disclaimer" id="statement-password-disclaimer"><ShieldCheck size={17}/><p>{copy.disclaimer}</p></div>
        {action === "email" && <p className="statement-password-email-note">{copy.emailNote}</p>}
      </div>
      <footer className="statement-password-actions"><button type="button" className="button outline" onClick={onCancel} disabled={busy}>{copy.cancel}</button><button type="button" className="button dark" onClick={() => onConfirm(selected)} disabled={!selected || busy}>{busy ? "Preparing protected file…" : copy.confirm} <ArrowRight size={15}/></button></footer>
    </section>
  </div>
}