import { useEffect, useMemo, useState, type ClipboardEvent } from 'react';
import { Box, Button, CloseButton, Field, FileUpload, Flex, Input, Text, Textarea } from '@chakra-ui/react';
import { MultiSelect, Select, type SelectOption } from '@/components/select';
import { colors } from '@/constants/theme';
import { AUTH_API_URL, getToken } from '@/utils/session';

/**
 * Where tickets go: the OneThunder Admin backend (admin-onethunder-be), which
 * saves them for the ticket inbox. Set VITE_TICKETS_API_URL; until it is set
 * they go to the authenticator as before.
 */
const TICKETS_API_URL = (import.meta.env.VITE_TICKETS_API_URL || AUTH_API_URL).replace(/\/+$/, '');

/**
 * "Raise a ticket": the ONEThunder support widget (bottom right). It asks what
 * kind of issue it is, then only the follow-ups that issue needs (which tab;
 * which tabs are missing for access; a short name for Other), a screenshot
 * (picked, dropped or pasted anywhere in the form; always required) and the text.
 * It sends POST {TICKETS_API_URL}/tickets with that, plus the period and filters
 * on screen, the page address and the browser. The OneThunder Admin backend
 * (admin-onethunder-be) saves it for the ticket inbox,
 * emails support and confirms to the person.
 */

export const TICKET_DASHBOARDS = ['Sales Pulse', 'Supply Chain Pulse', 'Distribution Pulse', 'RD Status', 'Procurement Pulse'] as const;
export type TicketDashboard = (typeof TICKET_DASHBOARDS)[number];

export interface TicketContext {
  /** e.g. "Tab: Summary · 2026-12-01 to 2026-12-31 · no comparison" */
  period?: string;
  /** e.g. "division: Pharma · team: North" ('' when none) */
  filters?: string;
}

const ACCESS_TABS = "I can't see some tabs";

/** Each kind of issue and the follow-up questions it asks. */
// Every ticket needs a screenshot: it shows where the problem is.
const ISSUES: Record<string, { tab?: 'required' | 'optional'; access?: boolean; describe?: boolean; placeholder: string }> = {
  'Wrong or missing numbers': {
    tab: 'required',
    placeholder: 'Which number looks wrong, what did you expect it to be, and where did you check it?',
  },
  'Something is broken': {
    tab: 'required',
    placeholder: 'What did you click, and what happened?',
  },
  'Access or login': {
    access: true,
    placeholder: 'Anything else we should know (e.g. your role, or who needs access)?',
  },
  'Idea or request': {
    tab: 'optional',
    placeholder: 'What would you like to see, and how would it help you?',
  },
  Other: { describe: true, placeholder: 'Tell us the details: what did you expect, and what did you see?' },
};

const ACCESS_PROBLEMS = [
  ACCESS_TABS,
  "I can't see some data (division, team, region…)",
  "I can't sign in, or I get signed out",
  'Someone else needs access',
];

const MAX_SHOT_BYTES = 5 * 1024 * 1024;
const SHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const BRAND = '#233A87';

const toOptions = (values: readonly string[]): SelectOption[] => values.map((value) => ({ value, label: value }));
/** react-select menus float on <body>, so the panel's scroll never cuts them off. */
const portal = typeof document !== 'undefined' ? document.body : undefined;

interface Shot {
  name: string;
  type: string;
  data: string; // data URL
}

function readFile(file: File): Promise<Shot> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name || 'pasted-image.png', type: file.type, data: String(reader.result) });
    reader.onerror = () => reject(new Error('read'));
    reader.readAsDataURL(file);
  });
}

function TicketIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M13 6v2M13 11v2M13 16v2" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4M7 9l5-5 5 5" />
      <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}

const labelCss = { fontSize: '14px', fontWeight: 600, color: colors.darkText } as const;

export function RaiseTicket({
  dashboard,
  tabs,
  currentTab,
  getContext,
}: {
  dashboard: TicketDashboard;
  /** Every tab of this dashboard, in menu order (also the ones the user cannot see). */
  tabs: string[];
  /** The tab on screen, chosen first in "Which tab?". */
  currentTab?: string;
  getContext: () => TicketContext;
}) {
  const [open, setOpen] = useState(false);
  const [issue, setIssue] = useState('');
  const [tab, setTab] = useState('');
  const [access, setAccess] = useState('');
  const [missingTabs, setMissingTabs] = useState<string[]>([]);
  const [describe, setDescribe] = useState('');
  const [message, setMessage] = useState('');
  const [shot, setShot] = useState<Shot | null>(null);
  const [uploadKey, setUploadKey] = useState(0);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const spec = issue ? ISSUES[issue] : null;
  const tabOptions = useMemo(() => toOptions(tabs), [tabs]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // A new kind of issue starts its follow-ups afresh; "Which tab?" starts on the tab on screen.
  const pickIssue = (next: string) => {
    setIssue(next);
    setTab(ISSUES[next]?.tab && currentTab && tabs.includes(currentTab) ? currentTab : '');
    setAccess('');
    setMissingTabs([]);
    setDescribe('');
    setError('');
  };

  const clearShot = () => {
    setShot(null);
    setUploadKey((k) => k + 1);
  };

  const reset = () => {
    pickIssue('');
    setMessage('');
    clearShot();
    setSent(null);
  };

  const takeFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!SHOT_TYPES.includes(file.type)) return setError('The screenshot must be a PNG, JPEG or WebP image');
    if (file.size > MAX_SHOT_BYTES) return setError('The screenshot is over 5 MB');
    try {
      setShot(await readFile(file));
      setError('');
    } catch {
      setError('The screenshot could not be read');
    }
  };

  const onPaste = (e: ClipboardEvent) => {
    const item = [...e.clipboardData.items].find((entry) => entry.type.startsWith('image/'));
    if (!item) return;
    e.preventDefault();
    void takeFile(item.getAsFile());
  };

  /** The answers to the follow-up questions, as label → value lines. */
  const details = (): { label: string; value: string }[] => {
    const lines: { label: string; value: string }[] = [];
    if (spec?.describe && describe.trim()) lines.push({ label: 'Issue', value: describe.trim() });
    if (spec?.tab && tab) lines.push({ label: 'Tab', value: tab });
    if (spec?.access && access) lines.push({ label: 'Access problem', value: access });
    if (spec?.access && access === ACCESS_TABS && missingTabs.length) lines.push({ label: 'Tabs not visible', value: missingTabs.join(', ') });
    return lines;
  };

  const problem = (): string => {
    if (!issue) return 'Choose what kind of issue you are facing';
    if (spec?.describe && describe.trim().length < 3) return 'Say in a few words what the issue is';
    if (spec?.tab === 'required' && !tab) return 'Choose which tab';
    if (!shot) return 'Add a screenshot that shows the problem';
    if (spec?.access && !access) return 'Choose the access problem';
    if (spec?.access && access === ACCESS_TABS && !missingTabs.length) return "Choose the tabs you can't see";
    if (message.trim().length < 5) return 'Tell us a little more (at least 5 characters)';
    return '';
  };

  const submit = async () => {
    const missing = problem();
    if (missing) return setError(missing);
    const token = getToken();
    if (!token) return setError('Your session has ended. Please sign in again.');
    setSending(true);
    setError('');
    try {
      const response = await fetch(`${TICKETS_API_URL}/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          category: issue,
          dashboard,
          details: details(),
          message: message.trim(),
          screenshot: shot ? { type: shot.type, data: shot.data } : null,
          context: { ...getContext(), page: window.location.href, browser: navigator.userAgent },
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { data?: { ticket_no?: string }; message?: string };
      if (!response.ok || !body.data?.ticket_no) throw new Error(body.message || 'Could not send the ticket. Please try again.');
      setSent(body.data.ticket_no);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the ticket. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {open ? (
        <Box
          role="dialog"
          aria-modal="false"
          aria-labelledby="raise-ticket-title"
          className="sp-pop"
          position="fixed"
          right="24px"
          bottom="84px"
          zIndex={1500}
          w="min(400px, calc(100vw - 32px))"
          maxH="calc(100vh - 110px)"
          display="flex"
          flexDirection="column"
          bg={colors.cardBg}
          borderRadius="10px"
          overflow="hidden"
          boxShadow={`0 18px 48px ${colors.shadow}`}
          onPaste={onPaste}
        >
          <Flex bg={BRAND} color="white" pl="20px" pr="12px" py="14px" align="center" justify="space-between" gap={3} flexShrink={0}>
            <Box minW={0}>
              <Text id="raise-ticket-title" fontSize="16px" fontWeight="700">Raise a ONEThunder ticket</Text>
              <Text fontSize="13px" opacity={0.85}>{dashboard} · we'll reply by email</Text>
            </Box>
            <CloseButton aria-label="Close" size="sm" color="white" _hover={{ bg: 'whiteAlpha.200' }} onClick={() => setOpen(false)} />
          </Flex>

          {sent ? (
            <Box px="20px" py="28px" textAlign="center">
              <Box mx="auto" mb={3} w="48px" h="48px" borderRadius="full" bg={colors.goodSoft} color={colors.good} display="grid" placeItems="center">
                <svg className="sp-check" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </Box>
              <Text fontSize="16px" fontWeight="700" color={colors.darkText}>Ticket {sent} sent</Text>
              <Text fontSize="14px" color={colors.mutedText} mt={1}>We'll reply to your email. Keep the number if you need to follow up.</Text>
              <Flex gap={2} mt={5} justify="center">
                <Button variant="outline" size="sm" onClick={reset}>Raise another</Button>
                <Button size="sm" bg={BRAND} color="white" _hover={{ bg: '#1d3274' }} onClick={() => { setOpen(false); reset(); }}>Done</Button>
              </Flex>
            </Box>
          ) : (
            <Box px="20px" py="16px" overflowY="auto" display="flex" flexDirection="column" gap="14px">
              <Field.Root required>
                <Field.Label css={labelCss}>What kind of issue are you facing? <Field.RequiredIndicator /></Field.Label>
                <Box w="100%">
                  <Select
                    value={issue}
                    onChange={pickIssue}
                    options={toOptions(Object.keys(ISSUES))}
                    placeholder="Choose one"
                    isSearchable={false}
                    menuPortalTarget={portal}
                    aria-label="What kind of issue are you facing?"
                  />
                </Box>
              </Field.Root>

              {spec?.describe ? (
                <Field.Root required className="sp-rise">
                  <Field.Label css={labelCss}>What's the issue? <Field.RequiredIndicator /></Field.Label>
                  <Input
                    value={describe}
                    onChange={(e) => setDescribe(e.target.value)}
                    maxLength={200}
                    placeholder="In a few words, e.g. The page logo is blurry"
                    fontSize="14px"
                    h="40px"
                    borderRadius="6px"
                    borderColor={colors.border}
                    bg={colors.cardBg}
                    _focusVisible={{ borderColor: BRAND, boxShadow: `none` }}
                  />
                </Field.Root>
              ) : null}

              {spec?.tab ? (
                <Field.Root required={spec.tab === 'required'} className="sp-rise">
                  <Field.Label css={labelCss}>
                    {spec.tab === 'required' ? 'Which tab?' : 'Which tab? (optional)'} {spec.tab === 'required' ? <Field.RequiredIndicator /> : null}
                  </Field.Label>
                  <Box w="100%">
                    <Select value={tab} onChange={setTab} options={tabOptions} placeholder="Choose a tab" menuPortalTarget={portal} aria-label="Which tab?" />
                  </Box>
                </Field.Root>
              ) : null}

              {spec?.access ? (
                <Field.Root required className="sp-rise">
                  <Field.Label css={labelCss}>What's the access problem? <Field.RequiredIndicator /></Field.Label>
                  <Box w="100%">
                    <Select value={access} onChange={(next) => { setAccess(next); setMissingTabs([]); }} options={toOptions(ACCESS_PROBLEMS)} placeholder="Choose one" isSearchable={false} menuPortalTarget={portal} aria-label="What's the access problem?" />
                  </Box>
                </Field.Root>
              ) : null}

              {spec?.access && access === ACCESS_TABS ? (
                <Field.Root required className="sp-rise">
                  <Field.Label css={labelCss}>Which tabs can't you see? <Field.RequiredIndicator /></Field.Label>
                  <Box w="100%">
                    <MultiSelect value={missingTabs} onChange={setMissingTabs} options={tabOptions} placeholder="Choose the tabs" menuPortalTarget={portal} aria-label="Which tabs can't you see?" />
                  </Box>
                  <Field.HelperText fontSize="12px" color={colors.mutedText}>Pick every tab you expected to see.</Field.HelperText>
                </Field.Root>
              ) : null}

              <Field.Root required>
                <Field.Label css={labelCss}>Screenshot <Field.RequiredIndicator /></Field.Label>
                {shot ? (
                  <Flex w="100%" align="center" gap={3} p={2} border="1px solid" borderColor={colors.border} borderRadius="6px">
                    <img src={shot.data} alt="Screenshot to send" style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 4 }} />
                    <Text flex="1" minW={0} fontSize="13px" color={colors.bodyText} truncate title={shot.name}>{shot.name}</Text>
                    <Button size="xs" variant="ghost" color={colors.bad} onClick={clearShot}>Remove</Button>
                  </Flex>
                ) : (
                  <FileUpload.Root
                    key={uploadKey}
                    w="100%"
                    maxFiles={1}
                    accept={SHOT_TYPES}
                    maxFileSize={MAX_SHOT_BYTES}
                    onFileAccept={(d) => void takeFile(d.files[0])}
                    onFileReject={(d) => setError(d.files[0]?.errors.includes('FILE_TOO_LARGE') ? 'The screenshot is over 5 MB' : 'The screenshot must be a PNG, JPEG or WebP image')}
                  >
                    <FileUpload.HiddenInput />
                    <FileUpload.Dropzone
                      w="100%"
                      minH="72px"
                      py={3}
                      borderRadius="6px"
                      border="1px dashed"
                      borderColor={colors.borderStrong}
                      bg={colors.sunkBg}
                      color={colors.mutedText}
                      cursor="pointer"
                      _hover={{ borderColor: BRAND, color: BRAND }}
                      _dragging={{ borderColor: BRAND, bg: colors.brandSoft }}
                    >
                      <UploadIcon />
                      <FileUpload.DropzoneContent>
                        <Text fontSize="13px" fontWeight="600" color={colors.darkText}>Drop an image, click to choose, or paste</Text>
                        <Text fontSize="12px">PNG, JPEG or WebP, up to 5 MB</Text>
                      </FileUpload.DropzoneContent>
                    </FileUpload.Dropzone>
                  </FileUpload.Root>
                )}
              </Field.Root>

              <Field.Root required>
                <Field.Label css={labelCss}>Tell us more <Field.RequiredIndicator /></Field.Label>
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={5000}
                  rows={4}
                  resize="vertical"
                  placeholder={spec?.placeholder ?? 'What did you expect, and what did you see?'}
                  fontSize="14px"
                  borderRadius="6px"
                  borderColor={colors.border}
                  bg={colors.cardBg}
                  _focusVisible={{ borderColor: BRAND, boxShadow: `none` }}
                />
              </Field.Root>

              <Text fontSize="12px" color={colors.mutedText} lineHeight="1.5">
                Sent from your signed-in account, with the period and filters you have on, this page's address and your browser.
              </Text>

              {error ? (
                <Text role="alert" fontSize="13px" color={colors.bad} fontWeight="600">{error}</Text>
              ) : null}

              <Button
                onClick={() => void submit()}
                loading={sending}
                loadingText="Sending…"
                h="44px"
                flexShrink={0}
                borderRadius="6px"
                bg={BRAND}
                color="white"
                fontSize="15px"
                fontWeight="600"
                _hover={{ bg: '#1d3274' }}
              >
                Send ticket
              </Button>
            </Box>
          )}
        </Box>
      ) : null}

      <Button
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        position="fixed"
        right="24px"
        bottom="20px"
        zIndex={1500}
        h="48px"
        px="20px"
        gap="10px"
        borderRadius="full"
        bg={BRAND}
        color="white"
        fontSize="14px"
        fontWeight="600"
        boxShadow={`0 10px 28px ${colors.shadow}`}
        _hover={{ bg: '#1d3274' }}
      >
        <TicketIcon />
        {open ? 'Close' : 'Raise a ticket'}
      </Button>
    </>
  );
}
