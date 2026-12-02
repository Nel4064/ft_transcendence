import { Language } from '@generated/prisma/client';

export type MailContent = { subject: string; text: string };

// Record<Language, ...> forces one entry per enum value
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

export function deletionRequestMail(language: Language, name: string, link: string): MailContent {
  const mails: Record<Language, MailContent> = {
    EN: {
      subject: 'Confirm the deletion of your CineClub account',
      text:
        `Hello ${name},\n\n` +
        `You asked to delete your CineClub account. To confirm, open this link and click the button:\n\n` +
        `${link}\n\n` +
        `The link expires in 30 minutes. If you didn't ask for this, ignore this email ` +
        `and change your password: your account stays as it is.\n\n` +
        `— CineClub`,
    },
    FR: {
      subject: 'Confirmez la suppression de votre compte CineClub',
      text:
        `Bonjour ${name},\n\n` +
        `Vous avez demandé la suppression de votre compte CineClub. Pour confirmer, ouvrez ce lien et cliquez sur le bouton :\n\n` +
        `${link}\n\n` +
        `Le lien expire dans 30 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail ` +
        `et changez votre mot de passe : votre compte reste inchangé.\n\n` +
        `— CineClub`,
    },
    ZH: {
      subject: '请确认删除您的 CineClub 账户',
      text:
        `${name}，您好：\n\n` +
        `您申请了删除 CineClub 账户。如需确认，请打开以下链接并点击按钮：\n\n` +
        `${link}\n\n` +
        `该链接将在 30 分钟后失效。如果这不是您本人的操作，请忽略此邮件并修改密码：您的账户不会有任何变化。\n\n` +
        `— CineClub`,
    },
  };
  return mails[language];
}

export function accountDeletedMail(language: Language, name: string, date: string): MailContent {
  const mails: Record<Language, MailContent> = {
    EN: {
      subject: 'Your CineClub account was deleted',
      text:
        `Hello ${name},\n\n` +
        `Your CineClub account and all its data were deleted on ${date} (UTC).\n\n` +
        `This email is your confirmation. We no longer hold any data about you.\n\n` +
        `— CineClub`,
    },
    FR: {
      subject: 'Votre compte CineClub a été supprimé',
      text:
        `Bonjour ${name},\n\n` +
        `Votre compte CineClub et toutes ses données ont été supprimés le ${date} (UTC).\n\n` +
        `Cet e-mail vous sert de confirmation. Nous ne détenons plus aucune donnée vous concernant.\n\n` +
        `— CineClub`,
    },
    ZH: {
      subject: '您的 CineClub 账户已删除',
      text:
        `${name}，您好：\n\n` +
        `您的 CineClub 账户及其所有数据已于 ${date}（UTC）删除。\n\n` +
        `此邮件即为确认。我们不再保存任何与您有关的数据。\n\n` +
        `— CineClub`,
    },
  };
  return mails[language];
}

export function memberRemovedMail(language: Language, name: string, date: string): MailContent {
  const mails: Record<Language, MailContent> = {
    EN: {
      subject: 'Your CineClub account was removed',
      text:
        `Hello ${name},\n\n` +
        `Your CineClub account was removed by the club's administrators on ${date} (UTC).\n\n` +
        `All data linked to your account has been deleted. We no longer hold any data about you.\n\n` +
        `— CineClub`,
    },
    FR: {
      subject: 'Votre compte CineClub a été supprimé',
      text:
        `Bonjour ${name},\n\n` +
        `Votre compte CineClub a été supprimé par les administrateurs du club le ${date} (UTC).\n\n` +
        `Toutes les données liées à votre compte ont été effacées. Nous ne détenons plus aucune donnée vous concernant.\n\n` +
        `— CineClub`,
    },
    ZH: {
      subject: '您的 CineClub 账户已被移除',
      text:
        `${name}，您好：\n\n` +
        `您的 CineClub 账户已于 ${date}（UTC）被俱乐部管理员移除。\n\n` +
        `与您账户相关的所有数据均已删除。我们不再保存任何与您有关的数据。\n\n` +
        `— CineClub`,
    },
  };
  return mails[language];
}
