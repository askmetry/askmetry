import 'server-only';
// Einzige Stelle, über die die Web-App den Hosted-Kern für Checks und Berichte anspricht (Seiten, Actions, Routen).
export { checkBrief, getCheckView, hashIp, hasVisibleProgress, markCheckProgressSeen, markResultViewed, peekCheckEmailCode, submitCheckEmail, trackBuyClick, trackCheckoutOpened, trackSampleOpened, trackSignupStarted, verifyCheckEmail } from '@askmetry/core/hosted/checks';
export { editCheckQuestions, editCheckTopics, type ListOp } from '@askmetry/core/hosted/check-edit';
export { checkResultForWorkspace, getReport, getReportPdf, reportsForWorkspace, startReport } from '@askmetry/core/hosted/reports';
