import { Language } from '@generated/prisma/client';

export type MailContent = { subject: string; text: string };

// GDPR export notification, in the user's preferred language.
// Record<Language, ...> forces one entry per enum value: adding a language
// to the schema breaks the build here until its text is written.
export function exportMail(language: Language, name: string, date: string): MailContent {
  const mails: Record<Language, MailContent> = {
    EN: {
      subject: 'Your CineClub data export',
      text:
        `Hello ${name},\n\n` +
        `A copy of your CineClub data was downloaded on ${date} (UTC).\n\n` +
        `If this wasn't you, change your password right away.\n\n` +
        `— CineClub`,
    },
    FR: {
      subject: 'Export de vos données CineClub',
      text:
        `Bonjour ${name},\n\n` +
        `Une copie de vos données CineClub a été téléchargée le ${date} (UTC).\n\n` +
        `Si ce n'était pas vous, changez immédiatement votre mot de passe.\n\n` +
        `— CineClub`,
    },
    ZH: {
      subject: '您的 CineClub 数据导出',
      text:
        `${name}，您好：\n\n` +
        `您的 CineClub 数据副本已于 ${date}（UTC）被下载。\n\n` +
        `如果这不是您本人的操作，请立即修改密码。\n\n` +
        `— CineClub`,
    },
  };
  return mails[language];
}
