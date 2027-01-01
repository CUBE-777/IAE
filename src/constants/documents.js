/**
 * src/constants/documents.js
 * سجل وثائق PDF وأدوارها. المجموعات هي نفسها المستعملة في صفحات الأقسام (roles.js) ولا تمنح أي صلاحية جديدة.
 * هذا الحارس للواجهة فقط؛ الحدّ الفعلي يبقى RLS ودوال SQL الأمنية التي تُقرأ منها البيانات.
 */
import { ROLES_MEMBERS, ROLES_CONTENT, ROLES_CONTENT_VIEW, ROLES_BUDGET, ROLES_MEMBER_SYSTEM } from './roles.js';

export const DOCUMENT_TYPES = [
  { key: 'members', roles: ROLES_MEMBERS },
  { key: 'attendance', roles: ROLES_CONTENT },
  { key: 'activities', roles: ROLES_CONTENT_VIEW },
  { key: 'finance', roles: ROLES_BUDGET },
  { key: 'board', roles: ROLES_CONTENT_VIEW },
  { key: 'cards', roles: ROLES_MEMBER_SYSTEM },
];

export const canExportDocument = (key, role) => !!DOCUMENT_TYPES.find((d) => d.key === key)?.roles.includes(role);

export function assertDocumentAccess(key, role) {
  if (!canExportDocument(key, role)) throw new Error('documents_forbidden');
}
