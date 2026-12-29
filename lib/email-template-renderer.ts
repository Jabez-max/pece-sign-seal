import dbConnect from '@/lib/mongodb';
import EmailTemplate from '@/models/EmailTemplate';
import {
  getEmailTemplateDefault,
  type EmailTemplateKey,
} from '@/lib/email-template-defaults';

function escapeEmailHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

type TemplateVariables = Record<string, string | number | null | undefined>;

function interpolate(template: string, variables: TemplateVariables) {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const value = variables[key];
    return value === null || value === undefined ? '' : String(value);
  });
}

export async function getRenderedEmailTemplate(
  key: EmailTemplateKey,
  variables: TemplateVariables
): Promise<{ subject: string; bodyText: string }> {
  const fallback = getEmailTemplateDefault(key);
  let subject = fallback.subject;
  let body = fallback.body;

  try {
    await dbConnect();
    const stored = await EmailTemplate.findOne({ key })
      .select('subject body')
      .lean();

    if (stored?.subject?.trim() && stored?.body?.trim()) {
      subject = stored.subject;
      body = stored.body;
    }
  } catch (error) {
    // Keep existing automated emails operational if the template lookup fails.
    console.error(`Email template lookup failed for ${key}; using defaults.`, error);
  }

  const renderedSubject = interpolate(subject, variables)
    .replace(/[\r\n]+/g, ' ')
    .trim();

  return {
    subject: renderedSubject || fallback.subject,
    bodyText: interpolate(body, variables).trim(),
  };
}

export function emailTemplateBodyToHtml(bodyText: string) {
  return bodyText
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) =>
      `<p style="font-size:14px;line-height:1.8;color:#475569;white-space:pre-wrap;margin:0 0 14px;">${escapeEmailHtml(paragraph).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');
}
