# src/lib/client/timed-fetch.ts

**Source:** `C:/dev/tradecatch/src/lib/client/timed-fetch.ts`

**Component:** [[Shared libraries]]

## Imports and re-exports

Arrows represent source-level dependencies. Type-only imports may disappear at runtime.

No local source imports detected.

## Imported by

- [[File 1f757ed765368688|src/components/BookAuditForm.tsx]] — source line(s) 31
- [[File df91ddd02a217123|src/components/CallDemo.tsx]] — source line(s) 13
- [[File 78bed9cdfb8c9c9d|src/components/ReferralForm.tsx]] — source line(s) 14
- [[File f678b54255c4b3bd|src/components/WebsiteRequestForm.tsx]] — source line(s) 20
- [[File 1fa45394bc2aaa21|src/components/admin/AdminAccountRecovery.tsx]] — source line(s) 7
- [[File 71f1b4d15d73d237|src/components/admin/AdminDemoBusinesses.tsx]] — source line(s) 9
- [[File 8016cf20f5782b5f|src/components/admin/AdminMfaGate.tsx]] — source line(s) 8
- [[File 9211bea3bb49c502|src/components/admin/AdminSalesLeads.tsx]] — source line(s) 10
- [[File 57572cebbd103496|src/components/admin/AdminSupportDesk.tsx]] — source line(s) 7
- [[File d514ac056816f285|src/components/admin/AdminSystemAlerts.tsx]] — source line(s) 6
- [[File 4bc7587da29ab26f|src/components/admin/AdminTokenGate.tsx]] — source line(s) 7
- [[File 8a9a8f7021e5d216|src/components/admin/AnnouncementForm.tsx]] — source line(s) 8
- [[File 86bab8e39a1d7f56|src/components/admin/BusinessControls.tsx]] — source line(s) 7
- [[File 31fddb3d55d53c79|src/components/admin/InstallationApprovals.tsx]] — source line(s) 16
- [[File 624f87ef64b2d482|src/components/admin/LaunchReadinessPanel.tsx]] — source line(s) 5
- [[File 31730c9f391adbf9|src/components/admin/MonitoringDesk.tsx]] — source line(s) 7
- [[File 364217aa6a4cc803|src/components/admin/PilotDesk.tsx]] — source line(s) 6
- [[File 6802477db8d55a75|src/components/admin/QaDesk.tsx]] — source line(s) 6
- [[File a2361c9f278b029b|src/components/admin/ReferralAdmin.tsx]] — source line(s) 14
- [[File 3aed7f6c482c5de1|src/components/admin/console/api.ts]] — source line(s) 4
- [[File 580b868509560f58|src/components/app/AccountManagement.tsx]] — source line(s) 11
- [[File 0bfbf6a909a38b55|src/components/app/AiCallHandlingSection.tsx]] — source line(s) 15
- [[File 2da58b888a798bae|src/components/app/ApiKeyCreateButton.tsx]] — source line(s) 7
- [[File 477852990e593378|src/components/app/AppShell.tsx]] — source line(s) 32
- [[File df446e9a993b8fd4|src/components/app/AppointmentDesk.tsx]] — source line(s) 37
- [[File 503f620cc0fb1665|src/components/app/AppointmentTestPanel.tsx]] — source line(s) 12
- [[File e5cd6e1dfbd818c4|src/components/app/AvailabilityEditor.tsx]] — source line(s) 9
- [[File 272a0c1c43a3d54d|src/components/app/BusinessFeaturesForm.tsx]] — source line(s) 10
- [[File 6fd3a301f1073a59|src/components/app/CalendarIntegrationPanel.tsx]] — source line(s) 8
- [[File de3b0ccfb40ae7ee|src/components/app/ConversationControlSelect.tsx]] — source line(s) 9
- [[File 4ec26358ff54dcc6|src/components/app/DiagnosticsPanel.tsx]] — source line(s) 9
- [[File b22bac71c4429798|src/components/app/EmailAutomationPanel.tsx]] — source line(s) 12
- [[File cb6072401ed5ff7f|src/components/app/EscalationRulesForm.tsx]] — source line(s) 10
- [[File 53f2616eb7db2457|src/components/app/FallbackSettingsForm.tsx]] — source line(s) 7
- [[File 9e6ff59c3e609634|src/components/app/GmailInbox.tsx]] — source line(s) 10
- [[File e41be4c3597b9c33|src/components/app/GmailMessageActions.tsx]] — source line(s) 7
- [[File e61c91554bb4f949|src/components/app/GmailSettings.tsx]] — source line(s) 13
- [[File f7da703e60016829|src/components/app/InboxActions.tsx]] — source line(s) 10
- [[File 486411e7a40b94f0|src/components/app/LeadWorkspace.tsx]] — source line(s) 17
- [[File a713329a4fb48e2e|src/components/app/LivePhoneTesting.tsx]] — source line(s) 17
- [[File 968163be9462332f|src/components/app/NewLeadForm.tsx]] — source line(s) 8
- [[File 007286028767e3c1|src/components/app/NotificationPreferencesForm.tsx]] — source line(s) 13
- [[File 676b7e4ca2c2bdc3|src/components/app/NotificationTestPanel.tsx]] — source line(s) 10
- [[File a8906869616a1981|src/components/app/OnboardingWizard.tsx]] — source line(s) 9
- [[File 2cebe5f5a4f04600|src/components/app/PasswordSettings.tsx]] — source line(s) 8
- [[File 529a931e4cc04126|src/components/app/PhoneSettingsForm.tsx]] — source line(s) 10
- [[File ed2053b77f460257|src/components/app/PilotFeedbackForm.tsx]] — source line(s) 7
- [[File 02b0c6707dfa5394|src/components/app/PipelineBoard.tsx]] — source line(s) 8
- [[File c5cab5f96d592365|src/components/app/QuoteIngestForm.tsx]] — source line(s) 8
- [[File 8c82cdfee817b12f|src/components/app/QuoteWordingApproval.tsx]] — source line(s) 7
- [[File c0c87abbdc5a2dae|src/components/app/ReceptionistCallHistory.tsx]] — source line(s) 15
- [[File 2775fd8f0d1a1384|src/components/app/ReceptionistOverview.tsx]] — source line(s) 9
- [[File c5a8c6714ac2c2aa|src/components/app/ReceptionistSettingsForm.tsx]] — source line(s) 18
- [[File e32d733e1f2e2c95|src/components/app/ReceptionistTestPanel.tsx]] — source line(s) 10
- [[File 00c7f51bd1b929bd|src/components/app/ReceptionistVoicePanel.tsx]] — source line(s) 9
- [[File 22e40deb8985727f|src/components/app/ReferralLinkCard.tsx]] — source line(s) 7
- [[File c752f4d6524b3c73|src/components/app/ReliabilityTestPanel.tsx]] — source line(s) 8
- [[File ce0b339a5f3950f8|src/components/app/ReviewsActions.tsx]] — source line(s) 8
- [[File 0eb8029c5e00faf2|src/components/app/SchedulePicker.tsx]] — source line(s) 19
- [[File 4afda2f442cfed4e|src/components/app/SecurityPanel.tsx]] — source line(s) 7
- [[File d391499e9dc51ce7|src/components/app/ServiceTypeEditor.tsx]] — source line(s) 7
- [[File 47dae15d74806880|src/components/app/SetPasswordFlow.tsx]] — source line(s) 7
- [[File a477b601ddf37e9e|src/components/app/SettingsIntegrationsForm.tsx]] — source line(s) 8
- [[File d7c03244792f1708|src/components/app/SimulateLeadButton.tsx]] — source line(s) 9
- [[File 7e3eb15c90f4ad42|src/components/app/SmsReceptionistSettingsForm.tsx]] — source line(s) 7
- [[File 189da77297a7207f|src/components/app/SupportHome.tsx]] — source line(s) 13
- [[File 8147fde9dbe30443|src/components/app/TeamCalendarsPanel.tsx]] — source line(s) 7
- [[File 5ee2dfd790b36548|src/components/app/TestCenterActions.tsx]] — source line(s) 7
- [[File 8bb02b938e37bc35|src/components/app/TicketThread.tsx]] — source line(s) 12
- [[File 9588d74132b293b6|src/components/app/UsageOverageConfirm.tsx]] — source line(s) 8
- [[File 482f1dbec0347efa|src/lib/client/use-action.ts]] — source line(s) 5
