/**
 * src/utils/auditActions.js
 * تسميات رموز العمليات في سجل العمليات (audit_logs.action) بالعربية والفرنسية والإنجليزية.
 * الرمز الخام يبقى محفوظًا في القاعدة ويُعرض كتلميح (title)؛ أي رمز غير معروف يُعرض كما هو (السلوك السابق).
 * مصدر الرموز: log_admin_action (الواجهة) ودوال SQL (migrations 0009…0068). يتحقق tests/audit-actions.test.js من تغطيتها كلها.
 */
export const AUDIT_ACTIONS = {
 "ADMIN_APPROVED_BOARD_PROFILE": {
  "ar": "اعتماد ملف عضو مكتب",
  "fr": "Fiche du bureau validée",
  "en": "Board profile approved"
 },
 "ADMIN_APPROVED_MEMBER_CARD_REQUEST": {
  "ar": "اعتماد طلب تعديل بطاقة عضو",
  "fr": "Demande de modification de carte validée",
  "en": "Member card update approved"
 },
 "ADMIN_APPROVED_REQUEST": {
  "ar": "قبول طلب انخراط",
  "fr": "Demande d’adhésion approuvée",
  "en": "Membership request approved"
 },
 "ADMIN_ARCHIVED_ACTIVITY": {
  "ar": "أرشفة نشاط",
  "fr": "Activité archivée",
  "en": "Activity archived"
 },
 "ADMIN_BUDGET_CATEGORY_CREATED": {
  "ar": "إضافة فئة ميزانية",
  "fr": "Catégorie budgétaire ajoutée",
  "en": "Budget category added"
 },
 "ADMIN_BUDGET_CATEGORY_UPDATED": {
  "ar": "تعديل فئة ميزانية",
  "fr": "Catégorie budgétaire modifiée",
  "en": "Budget category updated"
 },
 "ADMIN_BUDGET_CREATED": {
  "ar": "إضافة معاملة مالية",
  "fr": "Transaction ajoutée",
  "en": "Transaction added"
 },
 "ADMIN_BUDGET_UPDATED": {
  "ar": "تعديل معاملة مالية",
  "fr": "Transaction modifiée",
  "en": "Transaction updated"
 },
 "ADMIN_BUDGET_VOIDED": {
  "ar": "إلغاء معاملة مالية",
  "fr": "Transaction annulée",
  "en": "Transaction voided"
 },
 "ADMIN_CANCELLED_MEMBERSHIP": {
  "ar": "إلغاء انخراط",
  "fr": "Adhésion annulée",
  "en": "Membership cancelled"
 },
 "ADMIN_CLOSED_ATTENDANCE_CARD": {
  "ar": "إغلاق بطاقة الحضور",
  "fr": "Carte de présence fermée",
  "en": "Attendance card closed"
 },
 "ADMIN_CREATED_ACTIVITY": {
  "ar": "إضافة نشاط",
  "fr": "Activité ajoutée",
  "en": "Activity added"
 },
 "ADMIN_CREATED_ADMIN": {
  "ar": "إنشاء مسؤول",
  "fr": "Administrateur créé",
  "en": "Administrator created"
 },
 "ADMIN_CREATED_ANNOUNCEMENT": {
  "ar": "إضافة إعلان",
  "fr": "Annonce ajoutée",
  "en": "Announcement added"
 },
 "ADMIN_CREATED_BOARD_MEMBER": {
  "ar": "إضافة عضو مكتب",
  "fr": "Membre du bureau ajouté",
  "en": "Board member added"
 },
 "ADMIN_CREATED_INVITATIONS": {
  "ar": "إنشاء دعوات",
  "fr": "Invitations créées",
  "en": "Invitations created"
 },
 "ADMIN_CREATED_MEMBER": {
  "ar": "إضافة عضو",
  "fr": "Membre ajouté",
  "en": "Member added"
 },
 "ADMIN_DEACTIVATED_ADMIN": {
  "ar": "إزالة صلاحية مسؤول",
  "fr": "Accès administrateur retiré",
  "en": "Administrator access removed"
 },
 "ADMIN_DELETED_ACTIVITY": {
  "ar": "حذف نشاط",
  "fr": "Activité supprimée",
  "en": "Activity deleted"
 },
 "ADMIN_DELETED_ANNOUNCEMENT": {
  "ar": "حذف إعلان",
  "fr": "Annonce supprimée",
  "en": "Announcement deleted"
 },
 "ADMIN_DELETED_BOARD_MEMBER": {
  "ar": "حذف عضو مكتب",
  "fr": "Membre du bureau supprimé",
  "en": "Board member deleted"
 },
 "ADMIN_DELETED_IMAGE": {
  "ar": "حذف صورة",
  "fr": "Image supprimée",
  "en": "Image deleted"
 },
 "ADMIN_DELETED_INVITATION": {
  "ar": "حذف دعوة",
  "fr": "Invitation supprimée",
  "en": "Invitation deleted"
 },
 "ADMIN_EXPORTED_CARDS": {
  "ar": "تصدير بطاقات العضوية",
  "fr": "Export de cartes de membre",
  "en": "Exported membership cards"
 },
 "ADMIN_EXPORTED_DOCUMENT": {
  "ar": "تصدير وثيقة PDF",
  "fr": "Export d'un document PDF",
  "en": "Exported a PDF document"
 },
 "ADMIN_SAVED_CARD_DESIGN": {
  "ar": "حفظ تصميم بطاقة العضوية",
  "fr": "Modèle de carte enregistré",
  "en": "Saved card design"
 },
 "ADMIN_RESET_CARD_DESIGN": {
  "ar": "استعادة تصميم بطاقة العضوية",
  "fr": "Modèle de carte réinitialisé",
  "en": "Reset card design"
 },
 "ADMIN_DELETED_MEMBER": {
  "ar": "حذف عضو",
  "fr": "Membre supprimé",
  "en": "Member deleted"
 },
 "ADMIN_DISMISSED_MEMBER_ACCESS_REQUEST": {
  "ar": "رفض طلب مساعدة في الدخول",
  "fr": "Demande d’aide à la connexion écartée",
  "en": "Sign-in help request dismissed"
 },
 "ADMIN_GRANTED_ADMIN_TO_MEMBER": {
  "ar": "منح صفة إدارية لعضو",
  "fr": "Rôle d’administrateur accordé à un membre",
  "en": "Admin role granted to a member"
 },
 "ADMIN_HANDLED_MEMBER_ACCESS_REQUEST": {
  "ar": "معالجة طلب مساعدة في الدخول",
  "fr": "Demande d’aide à la connexion traitée",
  "en": "Sign-in help request handled"
 },
 "ADMIN_INTERNAL_FILE_DELETED": {
  "ar": "حذف ملف داخلي",
  "fr": "Fichier interne supprimé",
  "en": "Internal file deleted"
 },
 "ADMIN_INTERNAL_FILE_DOWNLOADED": {
  "ar": "تنزيل ملف داخلي",
  "fr": "Fichier interne téléchargé",
  "en": "Internal file downloaded"
 },
 "ADMIN_INTERNAL_FILE_UPLOADED": {
  "ar": "رفع ملف داخلي",
  "fr": "Fichier interne téléversé",
  "en": "Internal file uploaded"
 },
 "ADMIN_ISSUED_BOARD_PROFILE_LINK": {
  "ar": "إصدار رابط ملف عضو مكتب",
  "fr": "Lien de fiche du bureau émis",
  "en": "Board profile link issued"
 },
 "ADMIN_ISSUED_MEMBER_ACTIVATION_LINK": {
  "ar": "إصدار رابط تفعيل حساب عضو",
  "fr": "Lien d’activation de compte émis",
  "en": "Member activation link issued"
 },
 "ADMIN_LINKED_ADMIN_AS_MEMBER": {
  "ar": "ربط حساب إداري بعضو",
  "fr": "Compte administrateur lié à un membre",
  "en": "Admin account linked to a member"
 },
 "ADMIN_PROJECT_CREATED": {
  "ar": "إضافة مشروع",
  "fr": "Projet ajouté",
  "en": "Project added"
 },
 "ADMIN_PROJECT_DELETED": {
  "ar": "حذف مشروع",
  "fr": "Projet supprimé",
  "en": "Project deleted"
 },
 "ADMIN_PROJECT_PUBLISHED": {
  "ar": "نشر مشروع",
  "fr": "Projet publié",
  "en": "Project published"
 },
 "ADMIN_PROJECT_UNPUBLISHED": {
  "ar": "إلغاء نشر مشروع",
  "fr": "Projet dépublié",
  "en": "Project unpublished"
 },
 "ADMIN_PROJECT_UPDATED": {
  "ar": "تعديل مشروع",
  "fr": "Projet modifié",
  "en": "Project updated"
 },
 "ADMIN_PUBLISHED_ACTIVITY": {
  "ar": "نشر نشاط",
  "fr": "Activité publiée",
  "en": "Activity published"
 },
 "ADMIN_PUBLISHED_ATTENDANCE_CARD": {
  "ar": "نشر بطاقة الحضور",
  "fr": "Carte de présence publiée",
  "en": "Attendance card published"
 },
 "ADMIN_RECORDED_MEMBERSHIP": {
  "ar": "تسجيل انخراط",
  "fr": "Adhésion enregistrée",
  "en": "Membership recorded"
 },
 "ADMIN_REJECTED_MEMBER_CARD_REQUEST": {
  "ar": "رفض طلب تعديل بطاقة عضو",
  "fr": "Demande de modification de carte refusée",
  "en": "Member card update rejected"
 },
 "ADMIN_REJECTED_REQUEST": {
  "ar": "رفض طلب انخراط",
  "fr": "Demande d’adhésion refusée",
  "en": "Membership request rejected"
 },
 "ADMIN_REORDERED_BOARD": {
  "ar": "إعادة ترتيب المكتب",
  "fr": "Bureau réordonné",
  "en": "Board reordered"
 },
 "ADMIN_RESTORED_MEMBER": {
  "ar": "استرجاع عضو",
  "fr": "Membre restauré",
  "en": "Member restored"
 },
 "ADMIN_RETURNED_BOARD_PROFILE": {
  "ar": "إرجاع ملف عضو مكتب للتعديل",
  "fr": "Fiche du bureau renvoyée pour modification",
  "en": "Board profile returned for edits"
 },
 "ADMIN_REVOKED_INVITATION": {
  "ar": "إلغاء دعوة",
  "fr": "Invitation révoquée",
  "en": "Invitation revoked"
 },
 "ADMIN_SAVED_INVITATION_SETTINGS": {
  "ar": "حفظ إعدادات الدعوات",
  "fr": "Paramètres d’invitation enregistrés",
  "en": "Invitation settings saved"
 },
 "ADMIN_SENT_MEMBERSHIP_FORM": {
  "ar": "إرسال نموذج الانخراط",
  "fr": "Formulaire d’adhésion envoyé",
  "en": "Membership form sent"
 },
 "ADMIN_SET_GAMES_STATUS": {
  "ar": "تغيير حالة قسم الألعاب",
  "fr": "Statut de la section jeux modifié",
  "en": "Games section status changed"
 },
 "ADMIN_UNDID_ATTENDANCE": {
  "ar": "تراجع عن تسجيل حضور",
  "fr": "Présence annulée",
  "en": "Attendance undone"
 },
 "ADMIN_UNLINKED_ADMIN_AS_MEMBER": {
  "ar": "فك ربط حساب إداري بعضو",
  "fr": "Compte administrateur dissocié d’un membre",
  "en": "Admin account unlinked from a member"
 },
 "ADMIN_UPDATED_ACTIVITY": {
  "ar": "تعديل نشاط",
  "fr": "Activité modifiée",
  "en": "Activity updated"
 },
 "ADMIN_UPDATED_ADMIN": {
  "ar": "تعديل مسؤول",
  "fr": "Administrateur modifié",
  "en": "Administrator updated"
 },
 "ADMIN_UPDATED_ANNOUNCEMENT": {
  "ar": "تعديل إعلان",
  "fr": "Annonce modifiée",
  "en": "Announcement updated"
 },
 "ADMIN_UPDATED_BOARD_MEMBER": {
  "ar": "تعديل عضو مكتب",
  "fr": "Membre du bureau modifié",
  "en": "Board member updated"
 },
 "ADMIN_UPDATED_CONTENT": {
  "ar": "تعديل محتوى الموقع",
  "fr": "Contenu du site modifié",
  "en": "Site content updated"
 },
 "ADMIN_UPDATED_IMAGE": {
  "ar": "تعديل صورة",
  "fr": "Image modifiée",
  "en": "Image updated"
 },
 "ADMIN_UPDATED_MEMBER": {
  "ar": "تعديل عضو",
  "fr": "Membre modifié",
  "en": "Member updated"
 },
 "ADMIN_UPDATED_PEOPLE_CARDS": {
  "ar": "تحديث شكل البطاقات",
  "fr": "Apparence des cartes mise à jour",
  "en": "Card appearance updated"
 },
 "ADMIN_UPDATED_SETTINGS": {
  "ar": "تعديل الإعدادات",
  "fr": "Paramètres modifiés",
  "en": "Settings updated"
 },
 "ADMIN_UPLOADED_GALLERY_IMAGES": {
  "ar": "رفع صور إلى المعرض",
  "fr": "Images ajoutées à la galerie",
  "en": "Images added to the gallery"
 },
 "ADMIN_VIEWED_MEMBERSHIP_DOC": {
  "ar": "عرض وثيقة انخراط",
  "fr": "Document d’adhésion consulté",
  "en": "Membership document viewed"
 },
 "MEMBER_ACTIVATED_ACCOUNT": {
  "ar": "تفعيل حساب منخرط",
  "fr": "Compte adhérent activé",
  "en": "Member account activated"
 },
 "MEMBER_ACTIVATION_EMAIL_SET": {
  "ar": "تحديد بريد تفعيل الحساب",
  "fr": "E-mail d’activation défini",
  "en": "Activation e-mail set"
 },
 "MEMBER_RESET_PASSWORD_VIA_LINK": {
  "ar": "إعادة تعيين كلمة المرور برابط",
  "fr": "Mot de passe réinitialisé par lien",
  "en": "Password reset via link"
 },
 "MEMBER_SUBMITTED_BOARD_CARD": {
  "ar": "إرسال بطاقة المكتب للمراجعة",
  "fr": "Fiche du bureau soumise",
  "en": "Board card submitted"
 },
 "certificate_template_saved": {
  "ar": "حفظ قالب شهادة",
  "fr": "Modèle de certificat enregistré",
  "en": "Certificate template saved"
 },
 "certificate_campaign_created": {
  "ar": "إنشاء حملة شهادات",
  "fr": "Campagne de certificats créée",
  "en": "Certificate campaign created"
 },
 "certificate_campaign_updated": {
  "ar": "تعديل حملة شهادات",
  "fr": "Campagne de certificats modifiée",
  "en": "Certificate campaign updated"
 },
 "certificate_recipients_added": {
  "ar": "إضافة مستفيدين",
  "fr": "Bénéficiaires ajoutés",
  "en": "Recipients added"
 },
 "certificate_recipient_removed": {
  "ar": "حذف مستفيد",
  "fr": "Bénéficiaire retiré",
  "en": "Recipient removed"
 },
 "certificate_campaign_issued": {
  "ar": "إصدار حملة شهادات",
  "fr": "Campagne de certificats émise",
  "en": "Certificate campaign issued"
 },
 "certificate_batch_issued": {
  "ar": "إصدار دفعة شهادات",
  "fr": "Lot de certificats émis",
  "en": "Certificate batch issued"
 },
 "certificate_revoked": {
  "ar": "إلغاء شهادة",
  "fr": "Certificat révoqué",
  "en": "Certificate revoked"
 },
 "certificate_campaign_archived": {
  "ar": "أرشفة حملة شهادات",
  "fr": "Campagne de certificats archivée",
  "en": "Certificate campaign archived"
 },
 "certificate_privacy_changed": {
  "ar": "تقليل ظهور اسم الشهادة العام",
  "fr": "Visibilité publique du nom réduite",
  "en": "Public name visibility reduced"
 },
 "certificate_token_reissued": {
  "ar": "إعادة إصدار رمز التحقق",
  "fr": "Code de vérification réémis",
  "en": "Verification code reissued"
 },
 "certificate_secret_rotated": {
  "ar": "تدوير سرّ رموز الشهادات",
  "fr": "Secret des codes de certificats renouvelé",
  "en": "Certificate code secret rotated"
 },
 "certificate_email_enqueued": {
  "ar": "جدولة إرسال شهادة بالبريد",
  "fr": "Envoi d’un certificat programmé",
  "en": "Certificate e-mail queued"
 },
 "certificate_emails_enqueued": {
  "ar": "جدولة إرسال شهادات الحملة بالبريد",
  "fr": "Envoi des certificats de la campagne programmé",
  "en": "Campaign certificate e-mails queued"
 },
 "certificate_email_retried": {
  "ar": "إعادة محاولة إرسال شهادة",
  "fr": "Nouvel essai d’envoi d’un certificat",
  "en": "Certificate e-mail retried"
 },
 "certificate_email_sent": {
  "ar": "إرسال شهادة بالبريد",
  "fr": "Certificat envoyé par e-mail",
  "en": "Certificate e-mail sent"
 },
 "certificate_email_failed": {
  "ar": "فشل إرسال شهادة بالبريد",
  "fr": "Échec de l’envoi d’un certificat",
  "en": "Certificate e-mail failed"
 },
 "game_points_adjusted": {
  "ar": "تعديل نقاط لاعب",
  "fr": "Points d’un joueur ajustés",
  "en": "Player points adjusted"
 },
 "game_stage_grant_created": {
  "ar": "اعتماد/فتح مرحلة يدويًا",
  "fr": "Étape débloquée/validée manuellement",
  "en": "Stage manually unlocked/approved"
 },
 "game_stage_grant_deleted": {
  "ar": "سحب اعتماد/فتح مرحلة يدوي",
  "fr": "Déblocage/validation manuelle d’étape retiré",
  "en": "Manual stage unlock/approval removed"
 },
};

const GAME_ENTITIES = {
 "game_categories": {
  "ar": "فئة ألعاب",
  "fr": "catégorie de jeux",
  "en": "game category"
 },
 "games": {
  "ar": "لعبة",
  "fr": "jeu",
  "en": "game"
 },
 "game_challenges": {
  "ar": "تحدٍّ",
  "fr": "défi",
  "en": "challenge"
 },
 "game_challenge_solutions": {
  "ar": "حلّ تحدٍّ",
  "fr": "solution de défi",
  "en": "challenge solution"
 },
 "game_achievements": {
  "ar": "إنجاز",
  "fr": "succès",
  "en": "achievement"
 },
 "game_levels": {
  "ar": "مستوى",
  "fr": "niveau",
  "en": "level"
 }
};
const GAME_OPS = {
 "insert": {
  "ar": "إضافة",
  "fr": "ajout",
  "en": "added"
 },
 "update": {
  "ar": "تعديل",
  "fr": "modification",
  "en": "updated"
 },
 "delete": {
  "ar": "حذف",
  "fr": "suppression",
  "en": "deleted"
 }
};

// game_<table>_<insert|update|delete> يُولَّد ديناميكيًا من مشغّل game_admin_audit (0052)
const GAME_DYNAMIC = /^game_(game_categories|games|game_challenges|solution|game_achievements|game_levels)_(insert|update|delete)$/;

/** تسمية العملية بلغة الواجهة؛ لغة غير معروفة تعامل كعربية، ورمز غير معروف يرجع كما هو. */
export function auditActionLabel(action, lang) {
  if (typeof action !== 'string' || !action) return action;
  const L = lang === 'fr' || lang === 'en' ? lang : 'ar';
  const hit = AUDIT_ACTIONS[action];
  if (hit) return hit[L];
  const m = action.match(GAME_DYNAMIC);
  if (m) {
    const ent = GAME_ENTITIES[m[1] === 'solution' ? 'game_challenge_solutions' : m[1]];
    const op = GAME_OPS[m[2]];
    if (ent && op) return L === 'ar' ? `${op[L]} ${ent[L]}` : `${ent[L].charAt(0).toUpperCase()}${ent[L].slice(1)} — ${op[L]}`;
  }
  return action;
}
