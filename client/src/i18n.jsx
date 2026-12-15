import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * Lightweight bilingual layer: English is the source language, Arabic is a
 * dictionary keyed by the English text. A missing key falls back to English
 * instead of showing a raw key, so a partially translated screen still reads
 * properly.
 */

const AR = {
  // ---- shell ----
  'Give Feedback': 'أضف تقييمًا',
  'My Complaints': 'شكاواي',
  'Track a Complaint': 'تابع شكوى',
  'My Dashboard': 'لوحة أدائي',
  'Complaints Inbox': 'صندوق الشكاوى',
  'Admin Panel': 'لوحة الإدارة',
  'Log out': 'تسجيل الخروج',
  'Log in': 'تسجيل الدخول',
  'Notifications': 'الإشعارات',
  'The dean replied to your complaint (status: {status}).': 'ردّ العميد على شكواك (الحالة: {status}).',
  '{count} complaint(s) need attention.': '{count} شكوى تحتاج انتباهًا.',
  'New notification': 'إشعار جديد',
  'Mark read': 'تحديد كمقروء',
  'No notifications yet': 'لا توجد إشعارات بعد',
  'Main': 'القائمة الرئيسية',
  'How anonymity works': 'كيف يعمل السرية',
  'Language': 'اللغة',

  // ---- landing ----
  '🎓 Built for universities · anonymous by default': '🎓 مصمّم للجامعات · مجهول افتراضيًا',
  'Your voice matters.': 'صوتك مهم.',
  'Your identity stays hidden.': 'وهويتك تبقى مخفية.',
  'VoiceBox gives students a safe, structured way to rate their lecturers and report serious issues to the dean. Anonymity is built into the database: feedback and anonymous complaints carry no student reference at all, and a named complaint is a deliberate, warned-about exception.':
    'VoiceBox يمنح الطلاب طريقة آمنة ومنظّمة لتقييم أساتذتهم والإبلاغ عن المشكلات الجدية إلى العميد. السرية مبنية في تصميم قاعدة البيانات: التقييمات والشكاوى المجهولة مفيهاش أي ربط بالطالب، والشكوى المسماة استثناء بيتأكد منه الطالب قبل الإرسال.',
  'Open your workspace': 'افتح مساحتك',
  'Create an account': 'أنشئ حسابًا',
  'Track a complaint': 'تابع شكوى',
  '4 roles': '٤ أدوار',
  '5 roles': '٥ أدوار',
  'student · lecturer · TA · dean · admin': 'طالب · مدرّس · معيد · عميد · مدير نظام',
  'Feedback is always anonymous. A complaint is anonymous unless you choose to file it in your name — and then only the dean sees who you are.':
    'التقييم مجهول دايمًا. الشكوى مجهولة إلا لو اخترتي تقديمها باسمك، وساعتها العميد بس هو اللي يشوف مين إنتي.',
  'student · lecturer · dean · admin': 'طالب · مدرّس · عميد · مدير نظام',
  'Anonymous by default': 'مجهول افتراضيًا',
  'feedback rows carry no student reference': 'التقييمات مفيهاش أي مرجع للطالب',
  'Live replies': 'ردود فورية',
  'real-time dean notifications': 'إشعارات فورية من العميد',
  'How it works': 'كيف يعمل',
  'Three steps between a student and a better classroom — and nobody ever learns who spoke.':
    'ثلاث خطوات بين الطالب ومحاضرة أفضل — ولا أحد يعرف من تحدّث.',
  'Rate a course': 'قيّم المادة',
  'Students score lecturers on clarity, speed, interaction and organization — once per course, per semester.':
    'يقيّم الطلاب المدرّس في الوضوح والسرعة والتفاعل والتنظيم — مرة واحدة لكل مادة في كل فصل دراسي.',
  'Lecturers improve': 'المدرّس يتحسّن',
  'Dashboards turn hundreds of anonymous ratings into trends, category averages and the issues mentioned most.':
    'تحوّل اللوحات مئات التقييمات المجهولة إلى اتجاهات ومتوسطات لكل معيار وأكثر الملاحظات تكرارًا.',
  'Deans act': 'العميد يتصرّف',
  'Serious issues reach the dean privately. A random tracking code keeps the conversation two-way, still anonymous.':
    'المشكلات الجدية تصل للعميد بشكل خاص، وكود متابعة عشوائي يُبقي الحوار ثنائي الاتجاه وبلا هوية.',
  'Why VoiceBox is different': 'لماذا VoiceBox مختلف',
  'Anonymity is not a promise in a settings page — it is how the database is designed.':
    'السرية ليست وعدًا في صفحة إعدادات — إنها طريقة تصميم قاعدة البيانات.',
  'Anonymous by design': 'سري بالتصميم',
  'Feedback and complaint rows contain no student reference at all — not even the admin can see who wrote what.':
    'صفوف التقييمات والشكاوى لا تحتوي أي إشارة إلى الطالب — ولا حتى مدير النظام يستطيع معرفة من كتب ماذا.',
  'Dashboards that teach': 'لوحات تفيد فعلًا',
  'Lecturers see category averages, semester-over-semester trends and the issues mentioned most.':
    'يرى المدرّس متوسطات كل معيار، والاتجاه بين الفصول، وأكثر الملاحظات تكرارًا.',
  'Two-way, still anonymous': 'حوار ثنائي وسري',
  "A random tracking code lets you follow your complaint and read the dean's replies — no identity needed.":
    'كود متابعة عشوائي يتيح لك متابعة شكواك وقراءة ردود العميد — دون أي هوية.',
  'Ready to be heard?': 'جاهز أن يُسمع صوتك؟',
  'Your feedback shapes next semester — and your name stays out of it.':
    'تقييمك يصنع الفصل القادم — واسمك يبقى بعيدًا عنه.',
  'Get started free': 'ابدأ مجانًا',
  'Anonymous academic feedback & complaints': 'تقييم وشكاوى أكاديمية مجهولة',
  'Read how anonymity works': 'اقرأ كيف تعمل السرية',
  Urgency: 'الاستعجال',
  Sentiment: 'المشاعر',
  High: 'عالي',
  Medium: 'متوسط',
  Low: 'منخفض',
  Negative: 'سلبي',
  Positive: 'إيجابي',
  'Auto-analysis': 'تحليل تلقائي',
  'Text analysis': 'تحليل النص',
  'High urgency': 'استعجال عالي',
  'Medium urgency': 'استعجال متوسط',
  'Low urgency': 'استعجال منخفض',
  'This looks like an ID, email or phone number. It will be rejected: remove it to stay anonymous.': 'ده شكله رقم جامعي أو إيميل أو رقم تليفون. هيترفض: شيله عشان تفضل مجهول.',
  'Your text seems to introduce a name. Remove it if you want to stay anonymous.': 'النص شكله بيعرّف باسم. شيله لو عايز تفضل مجهول.',
  'Your text seems to introduce a name. If that is yours, the dean can read it.': 'النص شكله فيه اسم. لو ده اسمك، العميد هيقراه.',
  'Your text seems to introduce a name. If that is yours, the lecturer can read it.': 'النص شكله فيه اسم. لو ده اسمك، المدرّس هيقراه.',
  'Positive comment': 'تعليق إيجابي',
  'Negative comment': 'تعليق سلبي',
  'Automatic label from the comment text only. It can be wrong, and no label means not sure.': 'تصنيف تلقائي من نص التعليق فقط. ممكن يغلط، وغياب التصنيف معناه إن النظام مش متأكد.',
  'Negative sentiment': 'نبرة سلبية',
  'Positive sentiment': 'نبرة إيجابية',


  // ---- auth ----
  'Honest feedback needs a safe place.': 'التقييم الصادق يحتاج مكانًا آمنًا.',
  'VoiceBox keeps every rating and complaint anonymous — by design, not by promise.':
    'VoiceBox يحفظ كل تقييم وشكوى بسرية — بالتصميم لا بالوعد.',
  'No student reference is ever stored with feedback.': 'لا تُحفظ أي إشارة للطالب مع التقييم.',
  'Track complaints privately': 'تابع الشكاوى بخصوصية',
  "Follow the dean's replies with a random code.": 'تابع ردود العميد بكود عشوائي.',
  'Data that improves teaching': 'بيانات تحسّن التدريس',
  'Lecturers get trends, never names.': 'المدرّس يرى الاتجاهات، ولا يرى الأسماء أبدًا.',
  'Welcome back': 'أهلًا بعودتك',
  'Log in to your VoiceBox account.': 'سجّل الدخول إلى حسابك في VoiceBox.',
  'Email': 'البريد الإلكتروني',
  'Password': 'كلمة المرور',
  'Logging in…': 'جارٍ تسجيل الدخول…',
  'New here?': 'أول مرة هنا؟',
  'Please enter a valid email address': 'أدخل بريدًا إلكترونيًا صحيحًا',
  'Password must be at least 8 characters': 'كلمة المرور ٨ أحرف على الأقل',
  'Join your campus on VoiceBox.': 'انضم إلى حرمك الجامعي على VoiceBox.',
  'Students can self-register. Lecturer, dean and admin accounts are created by an administrator.':
    'الطلاب يمكنهم التسجيل بأنفسهم. حسابات المدرّسين والعمداء والإدارة ينشئها المدير.',
  'Rate your courses': 'قيّم موادك',
  'Once per course, per semester — always anonymous.': 'مرة لكل مادة في كل فصل — وبسرية دائمًا.',
  'Report serious issues': 'أبلغ عن المشكلات الجدية',
  'Complaints reach the dean, never your lecturer.': 'الشكاوى تصل للعميد، ولا تصل للمدرّس أبدًا.',
  'Lecturers grow': 'المدرّس يتطوّر',
  'Clear dashboards, zero exposure of students.': 'لوحات واضحة، وصفر تعريض للطلاب.',
  'Create your account': 'أنشئ حسابك',
  'It takes less than a minute.': 'يستغرق أقل من دقيقة.',
  'Full name': 'الاسم بالكامل',
  'At least 8 characters, with letters and numbers.': '٨ أحرف على الأقل، بها حروف وأرقام.',
  'Please enter your full name': 'أدخل اسمك بالكامل',
  'Password must be 8+ characters with letters and numbers': 'كلمة المرور ٨ أحرف أو أكثر وبها حروف وأرقام',
  'Creating…': 'جارٍ الإنشاء…',
  'Already registered?': 'لديك حساب بالفعل؟',

  // ---- student feedback ----
  'Give feedback': 'أضف تقييمًا',
  'Your rating is stored without any link to your identity. You can rate each lecturer/course once per semester.':
    'تقييمك يُحفظ دون أي ربط بهويتك. يمكنك تقييم كل مدرّس/مادة مرة واحدة في الفصل.',
  'Course': 'المادة',
  'Choose a course…': 'اختر مادة…',
  'Lecturer / TA': 'المدرّس / المعيد',
  'Choose…': 'اختر…',
  'You already submitted feedback for this course and lecturer this semester.':
    'سبق أن قيّمت هذه المادة وهذا المدرّس في هذا الفصل.',
  'Overall rating': 'التقييم العام',
  'Explanation speed': 'سرعة الشرح',
  'Clarity of the material': 'وضوح المادة',
  'Interaction & engagement': 'التفاعل والمشاركة',
  'Organization': 'التنظيم',
  'Comment (optional)': 'تعليق (اختياري)',
  'What went well? What should improve?': 'ما الذي كان جيدًا؟ وما الذي يحتاج تحسينًا؟',
  'Abusive language is rejected automatically. Never include your name.':
    'اللغة المسيئة تُرفض تلقائيًا. لا تكتب اسمك أبدًا.',
  'Submitting…': 'جارٍ الإرسال…',
  'Submit anonymously': 'أرسل بشكل مجهول',
  'Please rate every category': 'قيّم كل معيار من فضلك',
  'Thank you — feedback submitted anonymously': 'شكرًا لك — تم إرسال التقييم بشكل مجهول',
  'Nothing in this submission can be traced back to you. The lecturer sees the rating, never the rater.':
    'لا شيء في هذا التقييم يمكن ربطه بك. المدرّس يرى التقييم، ولا يرى من قيّمه.',
  'Rate another course': 'قيّم مادة أخرى',

  // ---- complaints ----
  'My complaints': 'شكاواي',
  'Complaints go to the dean only. Save the tracking code — it is the only way to follow the case.':
    'الشكاوى تصل للعميد فقط. احفظ كود المتابعة — فهو الطريق الوحيد لمتابعة الشكوى.',
  '✅ Complaint submitted — save this code': '✅ تم إرسال الشكوى — احفظ هذا الكود',
  "It is shown once and stored only as a hash. Use it on the tracking page to read the dean's replies.":
    'يُعرض مرة واحدة ويُحفظ كتجزئة فقط. استخدمه في صفحة المتابعة لقراءة ردود العميد.',
  'Track it now': 'تابعها الآن',
  'File a new complaint': 'قدّم شكوى جديدة',
  'Category': 'التصنيف',
  'Subject': 'الموضوع',
  'What happened?': 'ماذا حدث؟',
  'Who sees your name?': 'مين يشوف اسمك؟',
  'Anonymous 🔒': 'مجهولة 🔒',
  'In my name 🙋': 'باسمي 🙋',
  'Nothing ties this complaint to you. Keep the tracking code to follow it.':
    'مفيش أي حاجة تربط الشكوى بيك. احتفظي بكود المتابعة لمتابعتها.',
  'The dean will see your name, email and university ID. Your lecturer never does.':
    'العميد هيشوف اسمك وإيميلك ورقمك الجامعي. المدرّس مش هيشوف حاجة أبدًا.',
  'You chose to file this in your name, so the dean can follow up with you.':
    'اخترتي تقديمها باسمك، فالعميد يقدر يتواصل معاك.',
  'Your name, email and university ID will be shown to the dean and cannot be taken back. Send it in your name?':
    'اسمك وإيميلك ورقمك الجامعي هيتعرضوا للعميد ومش هينفع ترجعي في القرار. أرسلها باسمك؟',
  'The doctor this complaint is sent to will see your name, email and university ID. The dean will not.':
    'الدكتور اللي الشكوى هتروح له هو اللي هيشوف اسمك وإيميلك ورقمك الجامعي. العميد مش هيشوفها.',
  'The dean will see your name, email and university ID. The doctor this complaint is about never does.':
    'العميد هيشوف اسمك وإيميلك ورقمك الجامعي. الدكتور اللي الشكوى عنه مش هيشوف حاجة أبدًا.',
  'Do not write your name — the doctor never sees who filed it.':
    'لا تكتبي اسمك — الدكتور مش هيشوف مين قدّمها.',
  'You chose to file this in your name, so the doctor can follow up with you.':
    'اخترتي تقديمها باسمك، فالدكتور يقدر يتواصل معاك.',
  'Your name, email and university ID will be shown to the doctor this complaint is sent to and cannot be taken back. Send it in your name?':
    'اسمك وإيميلك ورقمك الجامعي هيتعرضوا للدكتور اللي الشكوى هتروح له ومش هينفع ترجعي في القرار. أرسلها باسمك؟',
  "It is shown once and stored only as a hash. Use it on the tracking page to read the doctor's replies.":
    'يُعرض مرة واحدة ويُحفظ كتجزئة فقط. استخدمه في صفحة المتابعة لقراءة ردود الدكتور.',
  'Copy the code': 'انسخي الكود',
  'Anonymous complaints are not listed here — only the code links them to anyone.':
    'الشكاوى المجهولة مش بتظهر هنا — الكود بس هو اللي يربطها بحد.',
  'Filed by': 'مقدَّمة من',
  'Named': 'باسم الطالب',
  'Anonymous 🔒 — no identity is stored for this complaint.': 'مجهولة 🔒 — مفيش أي هوية محفوظة للشكوى دي.',
  'This student chose to file in their name.': 'الطالب ده اختار يقدّم الشكوى باسمه.',
  'University ID': 'الرقم الجامعي',
  '9 digits. Shown to the dean only if you file a complaint in your name.':
    '٩ أرقام. يظهر للعميد فقط لو قدّمتي شكوى باسمك.',
  'University ID must be 9 digits': 'الرقم الجامعي لازم يكون ٩ أرقام',
  'Do not write your name — the dean never sees who filed it.': 'لا تكتب اسمك — العميد لا يرى من قدّمها.',
  'Related course (optional)': 'المادة المرتبطة (اختياري)',
  'Related lecturer (optional)': 'المدرّس المرتبط (اختياري)',
  'Evidence (optional, image or PDF)': 'مرفق (اختياري، صورة أو PDF)',
  'Submit to the dean': 'أرسل إلى العميد',
  'History': 'السجل',
  'No complaints yet': 'لا توجد شكاوى بعد',
  'Subject is too short': 'الموضوع قصير جدًا',
  'Please describe the issue in at least 10 characters': 'اشرح المشكلة في ١٠ أحرف على الأقل',
  'Open': 'افتح',
  'with your code to read replies.': 'بالكود الخاص بك لقراءة الردود.',
  'Inappropriate conduct': 'سلوك غير لائق',
  'Grading unfairness': 'ظلم في التصحيح',
  'Discrimination': 'تمييز',
  'Other': 'أخرى',
  'Enter the tracking code you received when you filed the complaint. No login needed.':
    'أدخل كود المتابعة الذي حصلت عليه عند تقديم الشكوى. لا حاجة لتسجيل الدخول.',
  'Tracking code': 'كود المتابعة',
  'Checking…': 'جارٍ التحقق…',
  'Check status': 'تحقّق من الحالة',
  'Dean replies': 'ردود العميد',
  'No replies yet — check back later.': 'لا ردود بعد — تحقّق لاحقًا.',
  'Status set to': 'الحالة أصبحت',
  'Filed': 'قُدّمت',
  'new': 'جديد',
  'under review': 'قيد المراجعة',
  'resolved': 'تم الحل',
  'escalated': 'مُصعّدة',

  // ---- lecturer dashboard ----
  'My feedback dashboard': 'لوحة تقييماتي',
  'Anonymous ratings from your students. You can never see who wrote what — that is the point.':
    'تقييمات مجهولة من طلابك. لا يمكنك أبدًا معرفة من كتب ماذا — وهذا هو المقصود.',
  'Loading dashboard…': 'جارٍ تحميل اللوحة…',
  'Results unlock at five responses': 'النتائج تُفتح عند خمسة تقييمات',
  'You have': 'لديك',
  'of': 'من',
  'anonymous responses needed.': 'تقييمات مجهولة مطلوبة.',
  'Showing averages or comments from a smaller group would make individual students identifiable, so VoiceBox keeps them hidden until the group is big enough.':
    'عرض المتوسطات أو التعليقات من مجموعة أصغر يجعل الطلاب معرّفين، لذلك يخفيها VoiceBox حتى تصبح المجموعة كافية.',
  'Responses': 'التقييمات',
  'Overall average': 'المتوسط العام',
  'Courses rated': 'المواد المقيّمة',
  'Top mentioned issue': 'أكثر ملاحظة تكرارًا',
  'Average per category': 'المتوسط لكل معيار',
  'Semester-over-semester trend': 'الاتجاه بين الفصول',
  'Per course': 'لكل مادة',
  'Average': 'المتوسط',
  'Most-mentioned issues (auto summary)': 'أكثر الملاحظات تكرارًا (ملخص تلقائي)',
  'The weekly job has not computed summaries yet.': 'لم يحسب التقرير الأسبوعي الملخصات بعد.',
  'Comments': 'التعليقات',
  'All courses': 'كل المواد',
  'All semesters': 'كل الفصول',
  'No feedback matches these filters yet.': 'لا توجد تقييمات مطابقة لهذه الفلاتر.',
  'Page': 'صفحة',
  'Prev': 'السابق',
  'Next': 'التالي',
  'This view has': 'هذا العرض به',
  'response': 'تقييم',
  'responses': 'تقييمات',
  'comments unlock at': 'التعليقات تُفتح عند',
  'mention(s)': 'إشارة',

  // ---- dean ----
  'Dean — complaints inbox': 'العميد — صندوق الشكاوى',
  "Only you can see complaints. The student's identity is never stored with the case.":
    'أنت وحدك من يرى الشكاوى. هوية الطالب لا تُحفظ مع الشكوى أبدًا.',
  'Total complaints': 'إجمالي الشكاوى',
  'New': 'جديد',
  'Under review': 'قيد المراجعة',
  'Resolved': 'تم الحل',
  'By category': 'حسب التصنيف',
  'Complaints per week': 'الشكاوى أسبوعيًا',
  'Most-complained lecturers': 'أكثر المدرّسين شكاوى',
  'Inbox': 'الصندوق',
  'Status': 'الحالة',
  'All': 'الكل',
  'No complaints match these filters 🎉': 'لا شكاوى مطابقة لهذه الفلاتر 🎉',
  'Lecturer': 'المدرّس',
  'Teaching Assistant': 'معيد',
  'View attached evidence ↗': 'عرض المرفق ↗',
  'Your reply (the student reads it via the tracking code)': 'ردّك (يقرأه الطالب بكود المتابعة)',
  'Set status': 'تعيين الحالة',
  'Sending…': 'جارٍ الإرسال…',
  'Send reply & notify student': 'أرسل الرد وأشعر الطالب',
  'Close': 'إغلاق',

  // ---- admin ----
  'Admin panel': 'لوحة الإدارة',
  'Manage courses, lecturers and accounts. Anonymity is structural: there is nothing here that reveals who wrote feedback or complaints.':
    'إدارة المواد والمدرّسين والحسابات. السرية بنيوية: لا يوجد هنا ما يكشف من كتب التقييم أو الشكوى.',
  'Accounts': 'الحسابات',
  'Courses': 'المواد',
  'Lecturers': 'المدرّسون',
  'Students': 'الطلاب',
  'Add a course': 'إضافة مادة',
  'Code': 'الكود',
  'Name': 'الاسم',
  'Semester': 'الفصل الدراسي',
  'Add course': 'أضف المادة',
  'Temp password': 'كلمة مرور مؤقتة',
  'Role': 'الدور',
  'Admin': 'مدير النظام',
  'Dean': 'عميد',
  'Student': 'طالب',
  'Assign lecturer to course': 'إسناد مدرّس لمادة',
  'Assign': 'إسناد',
  'Joined': 'تاريخ الانضمام',
  'Delete': 'حذف',
  'Course added': 'تمت إضافة المادة',
  'Account created': 'تم إنشاء الحساب',
  'Lecturer assigned': 'تم إسناد المدرّس',
  'Delete this account?': 'حذف هذا الحساب؟',

  // ---- anonymity explainer ----
  'How VoiceBox keeps you anonymous': 'كيف يحفظ VoiceBox سرّيتك',
  'Anonymity here is a property of the database, not a promise on a settings page. This page shows exactly what is stored and what can never be linked.':
    'السرية هنا خاصية في قاعدة البيانات، وليست وعدًا في صفحة إعدادات. هذه الصفحة توضّح ما يُحفظ بالضبط وما لا يمكن ربطه أبدًا.',
  'What is never stored': 'ما لا يُحفظ أبدًا',
  'Feedback rows have no student column at all. A complaint stores only a hash of a random tracking code. No API returns an author, and no dashboard has a field to show one.':
    'صفوف التقييم لا تحتوي أي عمود للطالب. الشكوى تحفظ تجزئة كود عشوائي فقط. لا يوجد API يعيد كاتبًا، ولا لوحة فيها حقل لعرضه.',
  'Timestamps are day-precise': 'الطوابع الزمنية بدقة اليوم فقط',
  'Both feedback tables store the day, not the millisecond, so a submission record cannot be lined up against a feedback row to identify who wrote it.':
    'جدولا التقييم يحفظان اليوم وليس الميلي ثانية، فلا يمكن مطابقة سجل الإرسال مع صف تقييم لمعرفة من كتبه.',
  'Small groups stay hidden': 'المجموعات الصغيرة تبقى مخفية',
  'A lecturer sees averages and comments only after five responses exist. Below that, one student would be the whole average.':
    'لا يرى المدرّس المتوسطات والتعليقات إلا بعد خمسة تقييمات. أقل من ذلك يجعل طالبًا واحدًا هو المتوسط كله.',
  'Photos lose their metadata': 'الصور تفقد بياناتها الوصفية',
  'Uploaded evidence is stripped of EXIF, GPS and camera data before it is stored, so a photo cannot reveal where or when it was taken.':
    'المرفقات تُنزع منها بيانات EXIF والموقع والكاميرا قبل الحفظ، فلا تكشف الصورة مكان أو وقت التقاطها.',
  'Nothing to hide behind a login': 'لا شيء مخفي خلف تسجيل الدخول',
  'Even an administrator with full database access sees ratings and anonymous complaints with no owner column to join on. A complaint filed under the student name is the one declared exception: the dean sees who filed it, and that link stays after the case is resolved.':
    'حتى مدير النظام بصلاحية كاملة على قاعدة البيانات يرى التقييمات والشكاوى المجهولة من غير أي عمود مالك يربطها بالطالب. الاستثناء المعلن هو الشكوى المسماة: العميد بس هو اللي يشوف صاحبها، والربط بيفضل حتى بعد ما الحالة تتحل.',
  'Back to home': 'العودة للرئيسية',

  // ---- email verification ----
  'Your email is not verified yet.': 'بريدك الإلكتروني غير مُفعّل بعد.',
  'Activate it so we can reach you about your account.': 'فعّله حتى نتمكن من التواصل معك بشأن حسابك.',
  'Verification is optional and does not limit your access.': 'التفعيل اختياري ولا يقيّد استخدامك للمنصة.',
  'Email sending is not set up on this demo, so verification is not required.': 'إرسال البريد غير مفعّل في هذه النسخة التجريبية، لذلك التفعيل غير مطلوب.',
  'Resend activation email': 'أعد إرسال رسالة التفعيل',
  'Activation email sent — check your inbox.': 'تم إرسال رسالة التفعيل — تحقّق من بريدك.',
  'Activation email created (no provider configured).': 'أُنشئ رابط التفعيل (لا يوجد مزوّد بريد مضبوط).',
  'Open the activation link': 'افتح رابط التفعيل',
  'Verifying your email…': 'جارٍ تفعيل بريدك…',
  'Email verified — you can log in now.': 'تم تفعيل البريد — يمكنك الدخول الآن.',
  'This activation link is invalid or has expired.': 'رابط التفعيل غير صحيح أو منتهي الصلاحية.',
  'Log in and ask for a new activation email from the banner at the top.': 'سجّل الدخول واطلب رسالة تفعيل جديدة من الشريط أعلى الصفحة.',
  'Go to login': 'اذهب لتسجيل الدخول',

  'Page {page} of {pages}': 'صفحة {page} من {pages}',
  'Grading': 'التصحيح',

  // ---- chart axis (short labels) ----
  'Overall': 'عام',
  'Speed': 'السرعة',
  'Clarity': 'الوضوح',
  'Interaction': 'التفاعل',

  // ---- 404 ----
  'Page not found': 'الصفحة غير موجودة',
  'The page you are looking for does not exist or was moved.': 'الصفحة التي تبحث عنها غير موجودة أو نُقلت.',
  'Go to the homepage': 'اذهب للصفحة الرئيسية',

  // ---- complaint routing: dean or doctor ----
  'Who should receive it?': 'مين يستلم الشكوى؟',
  'The dean 🎓': 'العميد 🎓',
  'A doctor 👨‍🏫': 'دكتور 👨‍🏫',
  'Choose the doctor': 'اختاري الدكتور',
  'Pick the related course below first, then choose the doctor it goes to.':
    'اختاري المادة تحت الأول، وبعدين حددي الدكتور اللي الشكوى هتروح له.',
  'The dean reads it in the complaints inbox.': 'العميد بيقراها في صندوق الشكاوى.',
  'Only that doctor sees it, in their own dashboard. The dean does not.':
    'الدكتور بس هو اللي يشوفها في لوحته، والعميد مش هيشوفها.',
  'Choose the doctor this complaint is for': 'اختاري الدكتور اللي الشكوى ليه',
  'Send to the doctor': 'إرسال للدكتور',
  'Complaints go to the dean, or to the doctor you choose. Save the tracking code — it is the only way to follow the case.':
    'الشكوى تروح للعميد أو للدكتور اللي تختاريه. احفظي كود المتابعة — هو الطريقة الوحيدة لمتابعة الحالة.',
  'Sent to': 'أُرسلت إلى',
  'the doctor you chose': 'الدكتور اللي اخترتيه',
  'Sent to the dean': 'أُرسلت إلى العميد',
  'Replies': 'الردود',
  'Complaints sent to me': 'شكاوى اتبعتت لي',
  'A student can send a complaint to you instead of the dean. Only you see the ones addressed to you.':
    'الطالب يقدر يبعت الشكوى لك بدل العميد، وإنت بس اللي تشوف الشكاوى الموجهة لك.',
  'No complaints addressed to you.': 'لا توجد شكاوى موجهة إليك.',
  'Replies so far': 'الردود حتى الآن',
  'Reply sent — the student sees it on the tracking page': 'تم إرسال الرد — الطالب يشوفه في صفحة المتابعة',
  'Choose file': 'اختاري ملفًا',
  'No file selected': 'لم يتم اختيار أي ملف',
  'Remove file': 'إزالة الملف',
};

const I18nContext = createContext({
  lang: 'en',
  isRTL: false,
  setLang: () => {},
  t: (text) => text,
  categoryLabel: (key) => key,
  statusLabel: (key) => String(key || '').replace(/_/g, ' '),
});

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('vb_lang') === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('vb_lang', lang);
    } catch {
      /* private mode: the choice just does not persist */
    }
  }, [lang]);

  const t = useCallback(
    (text, vars) => {
      let out = lang === 'ar' ? AR[text] ?? text : text;
      if (vars) {
        for (const [key, value] of Object.entries(vars)) out = out.replace(`{${key}}`, value);
      }
      return out;
    },
    [lang]
  );

  const categoryLabel = useCallback(
    (key) =>
      t(
        {
          inappropriate_conduct: 'Inappropriate conduct',
          grading_unfairness: 'Grading unfairness',
          discrimination: 'Discrimination',
          other: 'Other',
        }[key] || key
      ),
    [t]
  );

  const statusLabel = useCallback(
    (key) =>
      t(
        {
          new: 'new',
          under_review: 'under review',
          resolved: 'resolved',
          escalated: 'escalated',
        }[key] || String(key || '').replace(/_/g, ' ')
      ),
    [t]
  );

  const value = useMemo(
    () => ({ lang, isRTL: lang === 'ar', setLang, t, categoryLabel, statusLabel }),
    [lang, t, categoryLabel, statusLabel]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
  }
