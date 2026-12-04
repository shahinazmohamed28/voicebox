/**
 * API error text in both languages.
 *
 * The server sends a stable `code` and an English `message`. The client shows
 * the text below for the user's language and keeps the server's message as the
 * fallback for any code it does not know, so a new server error is never hidden.
 */
const BY_CODE = {
  BAD_CREDENTIALS: { en: 'Wrong email or password', ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' },
  EMAIL_TAKEN: { en: 'This email is already registered', ar: 'هذا البريد الإلكتروني مسجّل بالفعل' },
  UNIVERSITY_ID_TAKEN: { en: 'This university ID is already registered', ar: 'هذا الرقم الجامعي مسجّل بالفعل' },
  UNAUTHENTICATED: { en: 'Please log in to continue', ar: 'سجّل الدخول للمتابعة' },
  TOKEN_INVALID: { en: 'Your session has expired, please log in again', ar: 'انتهت جلستك، سجّل الدخول مرة أخرى' },
  REFRESH_INVALID: { en: 'Your session has expired, please log in again', ar: 'انتهت جلستك، سجّل الدخول مرة أخرى' },
  UNAUTHORIZED: { en: 'You are not authorized to do this', ar: 'غير مصرّح لك بهذا الإجراء' },
  FORBIDDEN: { en: 'You do not have permission for this action', ar: 'ليس لديك صلاحية لهذا الإجراء' },
  NOT_FOUND: { en: 'Not found', ar: 'غير موجود' },
  DAILY_CAP: { en: 'You reached the daily feedback limit', ar: 'وصلت إلى الحد اليومي للتقييمات، حاول غدًا' },
  NOT_ASSIGNED: { en: 'This lecturer does not teach this course', ar: 'هذا المدرّس لا يُدرّس هذه المادة' },
  PROFANITY: { en: 'Your text contains inappropriate language, please rephrase it', ar: 'النص يحتوي على ألفاظ غير لائقة، أعد صياغته من فضلك' },
  BAD_FILE: { en: 'Only PNG/JPEG/WebP images or PDFs are allowed', ar: 'المسموح فقط صور PNG أو JPEG أو WebP أو ملفات PDF' },
  IDENTITY_IN_TEXT: { en: 'Remove any ID number, email or phone number from the text: anonymous text must not identify you', ar: 'شيل أي رقم جامعي أو إيميل أو رقم تليفون من النص، النص المجهول لازم ميدلّش على هويتك' },
  RATE_LIMITED: { en: 'Too many attempts, try again later', ar: 'محاولات كثيرة، حاول مرة أخرى لاحقًا' },
  VERIFY_INVALID: { en: 'This activation link is invalid or has expired', ar: 'رابط التفعيل غير صالح أو منتهي' },
  SELF_DELETE: { en: 'You cannot delete your own account', ar: 'لا يمكنك حذف حسابك الشخصي' },
  NOT_STAFF: { en: 'User is not a lecturer or teaching assistant', ar: 'هذا المستخدم ليس مدرّسًا أو معيدًا' },
  NETWORK: { en: 'Cannot reach the server, check your connection', ar: 'تعذّر الاتصال بالخادم، تحقّق من الإنترنت' },
  INTERNAL_ERROR: { en: 'Something went wrong, please try again', ar: 'حدث خطأ ما، حاول مرة أخرى' },
};

// DUPLICATE is used by more than one rule, so it is told apart by its server message.
const DUPLICATE_AR = {
  'You already submitted feedback for this course and lecturer': 'سبق أن قيّمت هذا المدرّس في هذه المادة خلال هذا الفصل الدراسي',
  'Course code already exists': 'رمز المادة موجود بالفعل',
};

// VALIDATION_FAILED carries the first failing rule as an English sentence.
const VALIDATION_AR = {
  'A valid email is required': 'أدخل بريدًا إلكترونيًا صحيحًا',
  'Name must be 2-80 characters': 'الاسم يجب أن يكون من 2 إلى 80 حرفًا',
  'Password must be at least 8 characters': 'كلمة المرور يجب ألا تقل عن 8 أحرف',
  'Password must contain letters and numbers': 'كلمة المرور يجب أن تحتوي على حروف وأرقام',
  'University ID must be 9 digits': 'الرقم الجامعي يجب أن يكون 9 أرقام',
  'Subject and message are required': 'العنوان والرسالة مطلوبان',
  'Invalid value': 'بعض البيانات غير صحيحة، راجع الحقول وحاول مرة أخرى',
};

export function currentLang() {
  try {
    return localStorage.getItem('vb_lang') === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

/** Text for an API error in the given language; the server message is the fallback. */
export function errorMessage(code, serverMessage, lang = currentLang()) {
  if (code === 'VALIDATION_FAILED') {
    if (lang === 'ar') return VALIDATION_AR[serverMessage] || 'بعض البيانات غير صحيحة، راجع الحقول وحاول مرة أخرى';
    return serverMessage || 'Some of the data is not valid';
  }
  if (code === 'DUPLICATE') {
    if (lang === 'ar' && DUPLICATE_AR[serverMessage]) return DUPLICATE_AR[serverMessage];
    return serverMessage || (lang === 'ar' ? 'هذا العنصر موجود بالفعل' : 'Already exists');
  }
  const entry = BY_CODE[code];
  if (entry) return entry[lang] || entry.en;
  return serverMessage || (lang === 'ar' ? BY_CODE.INTERNAL_ERROR.ar : 'Request failed');
}
