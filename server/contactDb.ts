import { sharedSqliteDb as db } from './votingDb.ts';

export interface CommitteeMember {
  id: string;
  name: string;
  designation: string;
  whatsappNumber: string;
  show: boolean;
  displayOrder: number;
  updatedAt: string;
}

export interface ContactSettingsRow {
  pageHeading: string;
  introDescription: string;
  contactSectionHeading: string;
  institutionName: string;
  institutionDescription: string;
  institutionLocation: string;
  emailAddress: string;
  instagramUrl: string;
  facebookUrl: string;
  whatsappUrl: string;
  youtubeUrl: string;
  ticName: string;
  ticDesignation: string;
  ticEmail: string;
  showEmail: boolean;
  showInstagram: boolean;
  showFacebook: boolean;
  showWhatsapp: boolean;
  showYoutube: boolean;
  showTic: boolean;
  committeeMembers: CommitteeMember[];
  updatedAt: string;
}

db.exec(`
  CREATE TABLE IF NOT EXISTS contact_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    page_heading TEXT NOT NULL DEFAULT 'CONTACT US',
    intro_description TEXT NOT NULL DEFAULT 'Have a question about InfraX, our competitions, or participation? Get in touch with our organizing team.',
    contact_section_heading TEXT NOT NULL DEFAULT 'Official Channels',
    institution_name TEXT NOT NULL DEFAULT 'ICT Club of Bandaranayaka Maha Vidyalaya',
    institution_description TEXT NOT NULL DEFAULT 'Organizing Committee, InfraX ICT Day',
    institution_location TEXT NOT NULL DEFAULT 'Kegalle, Sri Lanka',
    email_address TEXT NOT NULL DEFAULT 'ictclub.bmv@gmail.com',
    instagram_url TEXT NOT NULL DEFAULT 'https://www.instagram.com/bcis.official/',
    facebook_url TEXT NOT NULL DEFAULT 'https://www.facebook.com/TheBCIS',
    whatsapp_url TEXT NOT NULL DEFAULT 'https://whatsapp.com/channel/0029Vb9LYhx96H4Z2tntrh2R',
    youtube_url TEXT NOT NULL DEFAULT '',
    tic_name TEXT NOT NULL DEFAULT '',
    tic_designation TEXT NOT NULL DEFAULT '',
    tic_email TEXT NOT NULL DEFAULT '',
    show_email INTEGER NOT NULL DEFAULT 1,
    show_instagram INTEGER NOT NULL DEFAULT 1,
    show_facebook INTEGER NOT NULL DEFAULT 1,
    show_whatsapp INTEGER NOT NULL DEFAULT 1,
    show_youtube INTEGER NOT NULL DEFAULT 0,
    show_tic INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS committee_members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    designation TEXT NOT NULL DEFAULT '',
    whatsapp_number TEXT NOT NULL DEFAULT '',
    show INTEGER NOT NULL DEFAULT 1,
    display_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );
`);

function seedContactSettingsIfNeeded(): void {
  const existing = db.prepare('SELECT id FROM contact_settings WHERE id = 1').get() as
    | { id: number }
    | undefined;
  if (!existing) {
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO contact_settings (
         id, page_heading, intro_description, contact_section_heading,
         institution_name, institution_description, institution_location,
         email_address, instagram_url, facebook_url, whatsapp_url, youtube_url,
         tic_name, tic_designation, tic_email,
         show_email, show_instagram, show_facebook, show_whatsapp, show_youtube, show_tic,
         updated_at
       ) VALUES (1, 'CONTACT US', 'Have a question about InfraX, our competitions, or participation? Get in touch with our organizing team.', 'Official Channels', 'ICT Club of Bandaranayaka Maha Vidyalaya', 'Organizing Committee, InfraX ICT Day', 'Kegalle, Sri Lanka', 'ictclub.bmv@gmail.com', 'https://www.instagram.com/bcis.official/', 'https://www.facebook.com/TheBCIS', 'https://whatsapp.com/channel/0029Vb9LYhx96H4Z2tntrh2R', '', '', '', '', 1, 1, 1, 1, 0, 0, ?)`
    ).run(nowIso);
  }

  // Ensure column exists in case SQLite database table already existed
  try {
    db.exec(`ALTER TABLE committee_members ADD COLUMN whatsapp_number TEXT NOT NULL DEFAULT ''`);
  } catch {
    // column already exists
  }

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM committee_members').get() as { cnt: number };
  if (countRow.cnt === 0) {
    const nowIso = new Date().toISOString();
    const defaultMembers = [
      { id: 'member-pres', name: '', designation: 'President', whatsappNumber: '', show: 1, displayOrder: 1 },
      { id: 'member-sec', name: '', designation: 'Secretary', whatsappNumber: '', show: 1, displayOrder: 2 },
      { id: 'member-org', name: '', designation: 'Organizer', whatsappNumber: '', show: 1, displayOrder: 3 },
      { id: 'member-tic', name: '', designation: 'Teacher-in-Charge', whatsappNumber: '', show: 1, displayOrder: 4 },
    ];
    const stmt = db.prepare(
      `INSERT INTO committee_members (id, name, designation, whatsapp_number, show, display_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const m of defaultMembers) {
      stmt.run(m.id, m.name, m.designation, m.whatsappNumber, m.show, m.displayOrder, nowIso);
    }
  }
}

seedContactSettingsIfNeeded();

export function getCommitteeMembers(): CommitteeMember[] {
  const rows = db.prepare('SELECT * FROM committee_members ORDER BY display_order ASC').all() as Array<{
    id: string;
    name: string;
    designation: string;
    whatsapp_number?: string;
    show: number;
    display_order: number;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name || '',
    designation: r.designation || '',
    whatsappNumber: r.whatsapp_number || '',
    show: r.show === 1,
    displayOrder: r.display_order ?? 0,
    updatedAt: r.updated_at,
  }));
}

export function getContactSettings(): ContactSettingsRow {
  const row = db.prepare('SELECT * FROM contact_settings WHERE id = 1').get() as {
    page_heading: string;
    intro_description: string;
    contact_section_heading: string;
    institution_name: string;
    institution_description: string;
    institution_location: string;
    email_address: string;
    instagram_url: string;
    facebook_url: string;
    whatsapp_url: string;
    youtube_url: string;
    tic_name: string;
    tic_designation: string;
    tic_email: string;
    show_email: number;
    show_instagram: number;
    show_facebook: number;
    show_whatsapp: number;
    show_youtube: number;
    show_tic: number;
    updated_at: string;
  };

  const committeeMembers = getCommitteeMembers();

  return {
    pageHeading: row.page_heading || 'CONTACT US',
    introDescription: row.intro_description || '',
    contactSectionHeading: row.contact_section_heading || 'Official Channels',
    institutionName: row.institution_name || 'ICT Club of Bandaranayaka Maha Vidyalaya',
    institutionDescription: row.institution_description || '',
    institutionLocation: row.institution_location || 'Kegalle, Sri Lanka',
    emailAddress: row.email_address || 'ictclub.bmv@gmail.com',
    instagramUrl: row.instagram_url || '',
    facebookUrl: row.facebook_url || '',
    whatsappUrl: row.whatsapp_url || '',
    youtubeUrl: row.youtube_url || '',
    ticName: row.tic_name || '',
    ticDesignation: row.tic_designation || '',
    ticEmail: row.tic_email || '',
    showEmail: row.show_email === 1,
    showInstagram: row.show_instagram === 1,
    showFacebook: row.show_facebook === 1,
    showWhatsapp: row.show_whatsapp === 1,
    showYoutube: row.show_youtube === 1,
    showTic: row.show_tic === 1,
    committeeMembers,
    updatedAt: row.updated_at,
  };
}

export interface UpdateContactSettingsInput {
  pageHeading?: string;
  introDescription?: string;
  contactSectionHeading?: string;
  institutionName?: string;
  institutionDescription?: string;
  institutionLocation?: string;
  emailAddress?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  whatsappUrl?: string;
  youtubeUrl?: string;
  ticName?: string;
  ticDesignation?: string;
  ticEmail?: string;
  showEmail?: boolean;
  showInstagram?: boolean;
  showFacebook?: boolean;
  showWhatsapp?: boolean;
  showYoutube?: boolean;
  showTic?: boolean;
  committeeMembers?: CommitteeMember[];
}

export function updateContactSettings(input: UpdateContactSettingsInput): ContactSettingsRow {
  const current = getContactSettings();

  const pageHeading = input.pageHeading !== undefined ? input.pageHeading.trim().slice(0, 100) || 'CONTACT US' : current.pageHeading;
  const introDescription = input.introDescription !== undefined ? input.introDescription.trim().slice(0, 500) : current.introDescription;
  const contactSectionHeading = input.contactSectionHeading !== undefined ? input.contactSectionHeading.trim().slice(0, 100) || 'Official Channels' : current.contactSectionHeading;
  const institutionName = input.institutionName !== undefined ? input.institutionName.trim().slice(0, 150) || 'ICT Club of Bandaranayaka Maha Vidyalaya' : current.institutionName;
  const institutionDescription = input.institutionDescription !== undefined ? input.institutionDescription.trim().slice(0, 250) : current.institutionDescription;
  const institutionLocation = input.institutionLocation !== undefined ? input.institutionLocation.trim().slice(0, 100) || 'Kegalle, Sri Lanka' : current.institutionLocation;
  const emailAddress = input.emailAddress !== undefined ? input.emailAddress.trim().slice(0, 120) : current.emailAddress;
  const instagramUrl = input.instagramUrl !== undefined ? input.instagramUrl.trim().slice(0, 300) : current.instagramUrl;
  const facebookUrl = input.facebookUrl !== undefined ? input.facebookUrl.trim().slice(0, 300) : current.facebookUrl;
  const whatsappUrl = input.whatsappUrl !== undefined ? input.whatsappUrl.trim().slice(0, 300) : current.whatsappUrl;
  const youtubeUrl = input.youtubeUrl !== undefined ? input.youtubeUrl.trim().slice(0, 300) : current.youtubeUrl;
  const ticName = input.ticName !== undefined ? input.ticName.trim().slice(0, 150) : current.ticName;
  const ticDesignation = input.ticDesignation !== undefined ? input.ticDesignation.trim().slice(0, 150) : current.ticDesignation;
  const ticEmail = input.ticEmail !== undefined ? input.ticEmail.trim().slice(0, 120) : current.ticEmail;

  const showEmail = input.showEmail !== undefined ? Boolean(input.showEmail) : current.showEmail;
  const showInstagram = input.showInstagram !== undefined ? Boolean(input.showInstagram) : current.showInstagram;
  const showFacebook = input.showFacebook !== undefined ? Boolean(input.showFacebook) : current.showFacebook;
  const showWhatsapp = input.showWhatsapp !== undefined ? Boolean(input.showWhatsapp) : current.showWhatsapp;
  const showYoutube = input.showYoutube !== undefined ? Boolean(input.showYoutube) : current.showYoutube;
  const showTic = input.showTic !== undefined ? Boolean(input.showTic) : current.showTic;

  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE contact_settings
     SET page_heading = ?, intro_description = ?, contact_section_heading = ?,
         institution_name = ?, institution_description = ?, institution_location = ?,
         email_address = ?, instagram_url = ?, facebook_url = ?, whatsapp_url = ?, youtube_url = ?,
         tic_name = ?, tic_designation = ?, tic_email = ?,
         show_email = ?, show_instagram = ?, show_facebook = ?, show_whatsapp = ?, show_youtube = ?, show_tic = ?,
         updated_at = ?
     WHERE id = 1`
  ).run(
    pageHeading,
    introDescription,
    contactSectionHeading,
    institutionName,
    institutionDescription,
    institutionLocation,
    emailAddress,
    instagramUrl,
    facebookUrl,
    whatsappUrl,
    youtubeUrl,
    ticName,
    ticDesignation,
    ticEmail,
    showEmail ? 1 : 0,
    showInstagram ? 1 : 0,
    showFacebook ? 1 : 0,
    showWhatsapp ? 1 : 0,
    showYoutube ? 1 : 0,
    showTic ? 1 : 0,
    nowIso
  );

  if (Array.isArray(input.committeeMembers)) {
    db.prepare('DELETE FROM committee_members').run();
    const insertStmt = db.prepare(
      `INSERT INTO committee_members (id, name, designation, whatsapp_number, show, display_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    input.committeeMembers.forEach((m, idx) => {
      const memberId = m.id?.trim() || `member-${Date.now()}-${idx}`;
      const name = (m.name ?? '').trim().slice(0, 150);
      const designation = (m.designation ?? '').trim().slice(0, 150);
      const whatsappNumber = (m.whatsappNumber ?? '').trim().slice(0, 50);
      const show = m.show ? 1 : 0;
      const displayOrder = typeof m.displayOrder === 'number' ? m.displayOrder : idx + 1;
      insertStmt.run(memberId, name, designation, whatsappNumber, show, displayOrder, nowIso);
    });
  }

  return getContactSettings();
}
