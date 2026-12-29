/**
 * Full text of the Terms of Service and the Privacy Policy, shown at
 * /legal/terms and /legal/privacy (register, login, first sign-in of an
 * admin-made account, Profile → Privacy & data).
 *
 * TERMS_VERSION must match the backend's TERMS_VERSION (consent.policy.ts):
 * register and /auth/accept-terms send it. Change it whenever this text
 * changes, in both places, so people are asked to accept again.
 *
 * Every statement here must stay true of the app and the backend. Before the
 * public launch, a lawyer in Bangladesh should review this text; the operator's
 * legal name and address are still to be added.
 */
export const TERMS_VERSION = '2026-12-v2';
export const LEGAL_UPDATED = '29 December 2026';

export type LegalDocId = 'terms' | 'privacy';

export type LegalSection = {
  heading: string;
  /** paragraphs, shown before the bullets */
  body?: string[];
  bullets?: string[];
  /** text after the bullets */
  after?: string[];
};

export type LegalDoc = {
  title: string;
  intro: string[];
  sections: LegalSection[];
};

const terms: LegalDoc = {
  title: 'Terms of Service',
  intro: [
    'These terms are an agreement between you and AI Healthcare ("we", "us"), the service behind this app. They apply when you create an account or use the app as a patient, as a family member managing a profile, or as a doctor.',
    'By creating an account, or by accepting these terms when you first sign in, you agree to them and to our Privacy Policy. If you do not agree, please do not use the app.',
  ],
  sections: [
    {
      heading: '1. Not for emergencies',
      body: [
        'The app is not an emergency service. If you or someone near you has chest pain, trouble breathing, heavy bleeding, signs of a stroke, a seizure, thoughts of self-harm or any other emergency, call 999 or go to the nearest hospital at once. Do not wait for a booking, a message or an answer from the app.',
      ],
    },
    {
      heading: '2. What the app does',
      body: ['The app helps you:'],
      bullets: [
        'find doctors whose registration with the Bangladesh Medical and Dental Council (BMDC) we have checked, and book a serial in their clinic or online sessions;',
        'see your appointments, prescriptions, visit summaries and the medical records you upload;',
        'keep track of your medicines, reminders and health readings;',
        'get general health information from our AI assistant, if you choose to use it;',
        'for doctors: manage sessions, see booked patients one by one, and write prescriptions.',
      ],
      after: [
        'The doctors on the app are independent medical professionals. Each doctor is responsible for their own medical advice, diagnosis and prescriptions. We check doctors\' registration and papers before they appear in the app, but we do not practise medicine ourselves.',
      ],
    },
    {
      heading: '3. Your account',
      bullets: [
        'You must be 18 or older to open an account. A parent or guardian can add and manage a child\'s profile from their own account under Family members, and is responsible for it.',
        'Give true and current details, including your name and mobile number. One account is for one person.',
        'Keep your password and verification codes to yourself. We will never ask you for them. You are responsible for what is done through your account.',
        'If you think someone else has used your account, change your password and tell us through Help & support straight away.',
      ],
    },
    {
      heading: '4. Booking and serials',
      bullets: [
        'Doctors see patients in sessions (for example 4 PM – 7 PM), one by one in serial order. You choose a date and session, not an exact time. Each session takes a set number of patients; when it is full, choose another date or session.',
        'Be ready from the start of your session. For a clinic visit, arrive in time for your serial. For an online visit, the app shows which serial is being seen and turns on your Join button when the doctor calls you.',
        'You can change the date or cancel for free up to 60 minutes before your session starts. A paid online visit cancelled in that time is refunded in full (section 6).',
        'A doctor may need to cancel or move a session, for example because of an emergency. We will tell you in the app as soon as we know, and you can book another date.',
        'Write the reason for your visit honestly. Only your doctor sees it.',
      ],
    },
    {
      heading: '5. Fees and payment',
      bullets: [
        'Each doctor sets their own fee, which can differ for clinic and online visits. The app shows the fee before you book.',
        'Clinic visits are paid at the clinic.',
        'Online visits are paid in the app when you book. Payments are handled by SSLCommerz, a payment gateway in Bangladesh, with bKash, Nagad, Rocket, cards and the other methods it offers. Your card number, PIN and wallet password go to SSLCommerz and your bank or wallet only; we never receive them.',
        'After you book an online visit you have 15 minutes to pay. Your place is kept for that time, and your serial is given when the payment arrives, in the order payments arrive. If you do not pay in time, the place is released and nothing is charged.',
        'The fee shown is the full amount you pay; there is no extra charge from us. Part of it is our service charge and the rest goes to the doctor.',
      ],
    },
    {
      heading: '6. Refunds for online visits',
      body: ['You do not need to ask for a refund in these cases. You get the full amount back when:'],
      bullets: [
        'you cancel up to 60 minutes before your session starts;',
        'the doctor or our team cancels your visit;',
        'the doctor does not see you in the session;',
        'your payment arrives after the place was released, after the session filled up, or for a visit already paid, or the gateway flags it for a security check.',
      ],
      after: [
        'There is no refund if you cancel later than 60 minutes before the session starts, or if the doctor calls you and you do not join.',
        'Refunds go back to the account you paid from. Banks and wallets usually take 7–10 working days to show them.',
        'If something about a payment looks wrong, contact us through Help & support with your booking ID.',
      ],
    },
    {
      heading: '7. Video visits',
      bullets: [
        'Online visits take place on Google Meet. Your doctor sends the meeting link in the app and admits only the email address on your booking, so join with that email.',
        'Google Meet is a service of Google. Google\'s own terms and privacy policy apply to the call itself.',
        'Take the call in a private place. Do not record the call, or take pictures of it, without the other person\'s agreement.',
        'If the call cannot work well enough for the doctor to help you, the doctor may ask you to visit the clinic instead.',
      ],
    },
    {
      heading: '8. The AI assistant and AI tools',
      bullets: [
        'The AI assistant gives general health information only from sources that a clinician has reviewed. It is not a doctor. It cannot examine you, diagnose you, prescribe or change your medicines.',
        'AI answers can be wrong or incomplete. Always follow your own doctor\'s advice, and never stop or change a medicine because of an AI answer.',
        'Using the AI assistant needs your separate consent, which you can withdraw at any time in Consent management. The Privacy Policy explains what is sent to the AI service.',
        'Some tools help doctors, for example by drafting a visit summary from the doctor\'s notes. A doctor reviews such a draft before you see it.',
      ],
    },
    {
      heading: '9. Medical records and prescriptions',
      bullets: [
        'You decide which doctors may see the records you upload, and for how long. You can stop sharing at any time.',
        'Upload only records that belong to you, or to a family member you manage, and only PDF, JPG or PNG files.',
        'A prescription, once a doctor issues it, cannot be edited. If it must change, the doctor cancels it with a reason and writes a new one.',
      ],
    },
    {
      heading: '10. Reviews',
      body: [
        'After a completed visit you can review the doctor. Keep it honest and about your own visit. Do not include anyone\'s personal details, abuse or advertising. We may hold back a review that breaks these rules.',
      ],
    },
    {
      heading: '11. Extra terms for doctors',
      bullets: [
        'You must hold a valid BMDC registration, and keep it valid for as long as you see patients through the app. Tell us at once if it is suspended or ends.',
        'Everything you send us, or that our team sends for you, must be true: your registration certificate, national ID card, specialist degree and profile details. We review them before your profile is shown to patients.',
        'Practise within your registration and the BMDC code of conduct, online as in your clinic. Decide yourself whether a patient can be helped online or must be seen in person.',
        'Keep patient information confidential and use it only to care for that patient. See a patient\'s records and readings only for their care.',
        'In a video visit, admit only the patient who booked, from the email on the booking.',
        'Keep your sessions up to date in the app, and cancel or move a session as early as you can when you must.',
      ],
    },
    {
      heading: '12. What you must not do',
      bullets: [
        'pretend to be someone else, or use another person\'s account;',
        'upload false, harmful or illegal content, or anything containing malware;',
        'try to get into accounts, data or parts of the service that are not yours, or disrupt the service;',
        'copy or collect data from the app by automated means;',
        'use the app to harass anyone or for any unlawful purpose.',
      ],
    },
    {
      heading: '13. Suspending or closing an account',
      body: [
        'You can ask to delete your account at any time from Privacy & data. The Privacy Policy explains what is removed and what must be kept by law.',
        'We may suspend or close an account that breaks these terms, puts patients at risk, or where a doctor\'s registration is no longer valid. Where it is safe and lawful, we will tell you why.',
      ],
    },
    {
      heading: '14. Our responsibility',
      body: [
        'We work to keep the app accurate, safe and available, but we cannot promise it will always be free of errors or interruptions. We are not responsible for the medical advice of the doctors on the app, for Google Meet, or for problems caused by your phone or internet connection.',
        'Nothing in these terms limits any right you have, or any responsibility we have, that cannot be limited under the law of Bangladesh.',
      ],
    },
    {
      heading: '15. Changes to these terms',
      body: [
        'We may update these terms when the service or the law changes. When we do, we will show you the new version in the app and ask you to accept it before you continue. The version and date are shown at the top of this page.',
      ],
    },
    {
      heading: '16. Law',
      body: ['These terms are governed by the laws of Bangladesh. Any dispute that we cannot settle together will be decided by the courts of Bangladesh.'],
    },
    {
      heading: '17. Contact us',
      body: [
        'Questions about these terms: open Help & support in the app and send us a request. Doctors can also contact the team that set up their account.',
      ],
    },
  ],
};

const privacy: LegalDoc = {
  title: 'Privacy Policy',
  intro: [
    'Your health information is personal. This policy explains what we collect, why, who can see it, how we protect it, and the choices you have. It applies to everyone who uses the app: patients, family members managed in an account, and doctors.',
    'We do not sell your information, and we do not use your health information for advertising.',
  ],
  sections: [
    {
      heading: '1. What we collect',
      body: ['Information you give us:'],
      bullets: [
        'Account: your name, mobile number, email address (optional), date of birth and gender. Your password is stored only in a scrambled form that cannot be turned back into the password.',
        'Health information: allergies, conditions, medicines, reminders, height, readings such as blood pressure and sugar, your emergency contact, and the profiles of family members you add.',
        'Appointments: the doctor, date, session and serial, and the reason for the visit you write.',
        'Payments for online visits: the amount, the method (for example bKash), the transaction and refund references, and when you paid. We never receive your card number, PIN or wallet password.',
        'Medical records you upload, such as reports and old prescriptions.',
        'AI conversations, if you use the AI assistant.',
        'Reviews you write and help requests you send us.',
        'Doctors: BMDC registration number, registration certificate, national ID card (front and back), specialist degree, experience, fees, languages and session times.',
      ],
      after: [
        'Information doctors add about you: prescriptions, visit notes, visit summaries and readings taken during a visit.',
        'Information about your use of the app: sign-in sessions, the device used for notifications, and security records of important actions such as sign-ins and password changes. In these records your IP address is kept only in a scrambled form.',
      ],
    },
    {
      heading: '2. How we use it',
      bullets: [
        'to run your account and verify your mobile number;',
        'to book appointments, give you a serial and keep you informed about your visits;',
        'to let your doctor care for you, and to show you your prescriptions and records;',
        'to send the reminders and notifications you choose;',
        'to check doctors\' registration and papers before they see patients;',
        'to answer your help requests;',
        'to keep the service and your account secure, and to find and stop misuse;',
        'to improve the app, using anonymous usage data only if you turn on "Share anonymous usage data";',
        'to meet our legal obligations.',
      ],
    },
    {
      heading: '3. Who can see your information',
      bullets: [
        'You. You can see everything in your account.',
        'The doctor you booked: your name, the reason for your visit and what they need to care for you. They can see your health readings from 24 hours before a confirmed appointment until 7 days after it is completed. Each time a doctor looks at your readings, it is recorded.',
        'Doctors you share records with: only the records you choose, only until the share ends or you stop it. You can see every time a shared record was opened.',
        'Our team: a small number of staff, only to verify doctors, answer help requests and keep the service safe. Staff cannot open the content of your medical records, and their views of account details are recorded.',
        'The public: only approved doctors\' profiles are shown (name, specialty, experience, fees, languages, reviews). A doctor\'s phone number and email address are never shown. Your reviews appear without your contact details.',
      ],
    },
    {
      heading: '4. Services that work for us',
      body: ['We use other companies to run the app. They may handle your information only to provide their service to us:'],
      bullets: [
        'hosting and database services that store the app\'s data;',
        'a file storage service (Cloudinary) that keeps uploaded records and doctors\' papers as private files;',
        'Anthropic, which provides the AI model behind the AI assistant and AI tools (see section 5);',
        'Google, for video visits on Google Meet;',
        'SSLCommerz, which takes payments for online visits and sends refunds. It receives the amount, a booking reference, and your name, mobile number and email for the receipt;',
        'SMS and notification services, to send verification codes, reminders and alerts.',
      ],
      after: ['We may also share information when the law requires it, or to protect someone\'s life or safety.'],
    },
    {
      heading: '5. AI processing',
      bullets: [
        'The AI assistant and the AI tools that use your health information work only with your consent. You can give or withdraw it at any time in Consent management.',
        'Before your text is stored or sent to the AI service, emails and long numbers such as phone and NID numbers are removed from it.',
        'The AI assistant does not receive your profile, records or prescriptions, only your question and passages from clinician-reviewed sources.',
        'When a doctor uses an AI tool for your visit, for example to draft a visit summary, the doctor\'s notes for that visit are sent to the AI service, and the doctor reviews the result.',
        'You can delete an AI conversation. Deleting it erases its messages.',
      ],
    },
    {
      heading: '6. Where your information is kept',
      body: [
        'Our service providers may store and process your information on servers outside Bangladesh. We choose providers that protect information to a high standard, and the same protections in this policy apply wherever it is kept.',
      ],
    },
    {
      heading: '7. How we protect it',
      bullets: [
        'All information travels between the app and our servers over an encrypted connection.',
        'Passwords are stored as a one-way scrambled form (Argon2), and an account locks for 15 minutes after 5 wrong passwords.',
        'Uploaded files are private. They are checked for their real type and for harmful content, and can be opened only through links that expire after 5 minutes.',
        'Sensitive security information is encrypted when stored. Our staff must use two-step sign-in.',
        'Important actions are recorded, so misuse can be found.',
      ],
      after: ['No system is perfectly secure. If a breach affects your information, we will tell you and do what the law requires.'],
    },
    {
      heading: '8. How long we keep it',
      body: [
        'We keep your information while your account is open. If you delete your account:',
      ],
      bullets: [
        'your identity is removed: your name, mobile number, email, address and emergency contact are erased, and the account can no longer be used;',
        'sign-in sessions, devices, notifications, AI conversations, reminders, help requests and the health information you entered yourself are deleted;',
        'your consents and record shares end;',
        'appointments, prescriptions, uploaded records and information entered by doctors are kept, no longer linked to your name, for as long as the law requires medical records to be kept;',
        'payment and refund records are kept for as long as accounting and tax law requires.',
      ],
      after: [
        'An account with an upcoming appointment cannot be deleted until the appointment is over or cancelled. Doctors\' accounts are closed by our team, because their patients\' records must stay available.',
      ],
    },
    {
      heading: '9. Your choices and rights',
      bullets: [
        'See and correct: change your details in Edit profile and Personal & medical info.',
        'Download: ask for a copy of your information in Privacy & data → Download my data.',
        'Control sharing: choose which doctors see your records in Consent management, and stop sharing at any time.',
        'Withdraw AI consent: in Consent management. This does not affect anything else in the app.',
        'Notifications: choose what you receive in Notifications.',
        'Delete: ask to delete your account in Privacy & data → Delete my account.',
      ],
      after: ['If you think we have not handled your information properly, please tell us through Help & support so we can put it right.'],
    },
    {
      heading: '10. Children',
      body: [
        'Children under 18 do not open their own accounts. A parent or guardian can add a child\'s profile under Family members and manage it. The parent or guardian makes the choices in this policy for the child.',
      ],
    },
    {
      heading: '11. Changes to this policy',
      body: [
        'When we change this policy, we will show you the new version in the app, with its date, and ask you to accept it again if the change is important.',
      ],
    },
    {
      heading: '12. Contact us',
      body: ['Questions about your privacy, or a request about your information: open Help & support in the app and send us a request.'],
    },
  ],
};

export const LEGAL_DOCS: Record<LegalDocId, LegalDoc> = { terms, privacy };

export function isLegalDocId(v: unknown): v is LegalDocId {
  return v === 'terms' || v === 'privacy';
}
