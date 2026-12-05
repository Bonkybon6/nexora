import PDFDocument from 'pdfkit';
import type { Response } from 'express';

export interface PdfReportData {
  incident: {
    id: string;
    title: string;
    description: string;
    channel: string;
    suspiciousUrl: string;
    suspiciousSender: string;
    category: string;
    threatType: string;
    severity: string;
    riskScore: number;
    confidence: number;
    status: string;
    potentialImpact: string;
    immediatePrecautions: string[];
    recommendedResponse: string[];
    recoveryRecommendations: string[];
    preventionMeasures: string[];
    aiStatus: string;
    createdAt: string;
    updatedAt: string;
  };
  user: {
    preferredName: string;
    email: string;
    userCategory: string;
    country: string;
    isMinor: boolean;
  };
  tasks: Array<{
    title: string;
    priority: string;
    phase: string;
    isCompleted: boolean;
    completedAt: string | null;
    notes: string;
  }>;
  timeline: Array<{
    createdAt: string;
    category: string;
    description: string;
    actorName: string;
  }>;
  notes: Array<{
    createdAt: string;
    content: string;
  }>;
}

export function streamIncidentPdfReport(res: Response, data: PdfReportData): void {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });

  const safeFilename = `shieldly-incident-${data.incident.id.slice(0, 8)}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  doc.pipe(res);

  // Header Banner
  doc.rect(0, 0, doc.page.width, 84).fill('#060A13');
  doc.fillColor('#3B82F6').fontSize(18).font('Helvetica-Bold').text('SHIELDLY', 48, 24);
  doc
    .fillColor('#94A3B8')
    .fontSize(9)
    .font('Helvetica')
    .text('Detect. Defend. Recover. Stay Shielded.  |  Cyber Incident Response Report', 48, 48);

  doc
    .fillColor('#CBD5E1')
    .fontSize(8)
    .text(`Generated: ${new Date().toISOString()}`, 48, 62);

  doc.moveDown(3);
  doc.fillColor('#0F172A');

  const sectionHeader = (title: string) => {
    doc.moveDown(0.8);
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#1E3A8A').text(title);
    doc
      .moveTo(48, doc.y + 2)
      .lineTo(doc.page.width - 48, doc.y + 2)
      .strokeColor('#CBD5E1')
      .lineWidth(0.75)
      .stroke();
    doc.moveDown(0.5);
    doc.fillColor('#1E293B').fontSize(10).font('Helvetica');
  };

  // Incident Summary
  sectionHeader('1. Incident Reference & Reporter');
  doc.text(`Reference ID: ${data.incident.id}`);
  doc.text(`Title: ${data.incident.title}`);
  doc.text(
    `Reporter: ${data.user.preferredName} (${data.user.userCategory}, ${data.user.country})${
      data.user.isMinor ? ' — Minor Safety Mode Active' : ''
    }`
  );
  if (!data.user.isMinor) {
    doc.text(`Account Email: ${data.user.email}`);
  }
  doc.text(`Reported At: ${data.incident.createdAt}`);
  doc.text(`Current Status: ${data.incident.status}  |  Channel: ${data.incident.channel}`);

  // AI Assessment
  sectionHeader('2. AI-Assisted Classification & Risk Estimate');
  doc.fontSize(8.5).fillColor('#475569').text(
    'Note: Category, risk score, and confidence below are AI-assisted estimates based on user-supplied evidence, not deterministic forensic proof.'
  );
  doc.moveDown(0.3);
  doc.fontSize(10).fillColor('#1E293B');
  doc.text(`AI Analysis Status: ${data.incident.aiStatus}`);
  doc.text(`Category: ${data.incident.category}  |  Threat Mechanism: ${data.incident.threatType}`);
  doc.text(
    `Severity: ${data.incident.severity}  |  AI-Assisted Risk Score: ${data.incident.riskScore}/100  |  Confidence: ${data.incident.confidence}%`
  );
  if (data.incident.suspiciousUrl) {
    doc.text(`Submitted URL: ${data.incident.suspiciousUrl}`);
  }
  if (data.incident.suspiciousSender) {
    doc.text(`Submitted Sender: ${data.incident.suspiciousSender}`);
  }
  doc.moveDown(0.4);
  doc.font('Helvetica-Bold').text('Reported Description:');
  doc.font('Helvetica').text(data.incident.description);
  if (data.incident.potentialImpact) {
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').text('Potential Impact:');
    doc.font('Helvetica').text(data.incident.potentialImpact);
  }

  // Checklist Progress
  const completed = data.tasks.filter((t) => t.isCompleted);
  const pending = data.tasks.filter((t) => !t.isCompleted);

  sectionHeader(`3. Response Checklist (${completed.length}/${data.tasks.length} Completed)`);
  if (completed.length > 0) {
    doc.font('Helvetica-Bold').text('Completed Actions:');
    doc.font('Helvetica');
    completed.forEach((t, idx) => {
      doc.text(`${idx + 1}. [DONE] [${t.priority}] ${t.title}${t.completedAt ? ` (${t.completedAt})` : ''}`);
      if (t.notes) doc.fontSize(9).fillColor('#475569').text(`   Note: ${t.notes}`).fontSize(10).fillColor('#1E293B');
    });
    doc.moveDown(0.4);
  }
  if (pending.length > 0) {
    doc.font('Helvetica-Bold').text('Pending Actions:');
    doc.font('Helvetica');
    pending.forEach((t, idx) => {
      doc.text(`${idx + 1}. [PENDING] [${t.priority} / ${t.phase}] ${t.title}`);
    });
  }

  // Recommendations & Recovery
  sectionHeader('4. Recommendations & Recovery Plan');
  const writeBulletList = (label: string, items: string[]) => {
    if (items.length === 0) return;
    doc.font('Helvetica-Bold').text(label);
    doc.font('Helvetica');
    items.forEach((item) => doc.text(`• ${item}`));
    doc.moveDown(0.3);
  };
  writeBulletList('Immediate Precautions:', data.incident.immediatePrecautions);
  writeBulletList('Recommended Response:', data.incident.recommendedResponse);
  writeBulletList('Recovery Recommendations:', data.incident.recoveryRecommendations);
  writeBulletList('Long-Term Prevention:', data.incident.preventionMeasures);

  // Investigator Notes
  if (data.notes.length > 0) {
    sectionHeader('5. Incident Notes');
    data.notes.forEach((n) => {
      doc.fontSize(9).fillColor('#475569').text(n.createdAt);
      doc.fontSize(10).fillColor('#1E293B').text(n.content);
      doc.moveDown(0.3);
    });
  }

  // Timeline
  sectionHeader('6. Chronological Audit Timeline');
  data.timeline.forEach((ev) => {
    doc.fontSize(9).fillColor('#475569').text(`${ev.createdAt}  |  ${ev.category}  |  ${ev.actorName}`);
    doc.fontSize(10).fillColor('#1E293B').text(ev.description);
    doc.moveDown(0.25);
  });

  doc.end();
}
