import { useState } from 'react'
import { callAIAgent } from '@/utils/aiAgent'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Mail,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Edit2,
  Trash2,
  Upload,
  FileText,
  AlertCircle,
  Users
} from 'lucide-react'

// Agent ID for Email Outreach Agent
const AGENT_ID = '6964e55f53963ad1e1150092'

// Types
interface EmailDraft {
  id: string
  to: string
  subject: string
  body: string
  status: 'draft' | 'sending' | 'sent' | 'failed'
  error?: string
}

interface GeneratePayload {
  action: 'generate'
  subject_template: string
  body_context: string
  tone: string
  recipients: string[]
}

interface SendPayload {
  action: 'send'
  emails: Array<{
    to: string
    subject: string
    body: string
  }>
}

// Sample data for testing
const SAMPLE_SUBJECT = 'Quick question about {{company}}'
const SAMPLE_PITCH = 'We help SaaS companies increase demo bookings by 40% through AI-powered outreach automation'
const SAMPLE_RECIPIENTS = 'john@acmecorp.com\nsarah@startup.io\nmike@techco.com'

export default function Home() {
  // Campaign Setup State
  const [subjectTemplate, setSubjectTemplate] = useState(SAMPLE_SUBJECT)
  const [bodyContext, setBodyContext] = useState(SAMPLE_PITCH)
  const [tone, setTone] = useState('Professional')
  const [recipientsText, setRecipientsText] = useState(SAMPLE_RECIPIENTS)

  // Email Drafts State
  const [drafts, setDrafts] = useState<EmailDraft[]>([])
  const [selectedDrafts, setSelectedDrafts] = useState<Set<string>>(new Set())

  // UI State
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editingDraft, setEditingDraft] = useState<EmailDraft | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Parse recipients from textarea
  const parseRecipients = (text: string): string[] => {
    return text
      .split(/[\n,]+/)
      .map(email => email.trim())
      .filter(email => email.length > 0 && email.includes('@'))
  }

  // Parse CSV file
  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const text = event.target?.result as string
      const emails = text
        .split(/[\n,]+/)
        .map(line => line.trim())
        .filter(line => line.includes('@'))

      setRecipientsText(emails.join('\n'))
    }
    reader.readAsText(file)
  }

  // Generate email drafts
  const handleGenerateEmails = async () => {
    setError(null)
    setSuccessMessage(null)

    const recipients = parseRecipients(recipientsText)

    if (recipients.length === 0) {
      setError('Please enter at least one valid email address')
      return
    }

    if (!subjectTemplate.trim()) {
      setError('Please enter a subject line template')
      return
    }

    if (!bodyContext.trim()) {
      setError('Please enter your email pitch/context')
      return
    }

    setLoading(true)

    try {
      const payload: GeneratePayload = {
        action: 'generate',
        subject_template: subjectTemplate,
        body_context: bodyContext,
        tone: tone,
        recipients: recipients
      }

      const result = await callAIAgent(JSON.stringify(payload), AGENT_ID)

      if (result.success && result.response.status === 'success') {
        const generatedDrafts = result.response.result.drafts || []

        const newDrafts: EmailDraft[] = generatedDrafts.map((draft: any, index: number) => ({
          id: `draft-${Date.now()}-${index}`,
          to: draft.to || recipients[index] || '',
          subject: draft.subject || subjectTemplate,
          body: draft.body || '',
          status: 'draft' as const
        }))

        setDrafts(newDrafts)
        setSuccessMessage(`Generated ${newDrafts.length} personalized email drafts`)
      } else {
        setError(result.response.message || 'Failed to generate emails')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate emails')
    } finally {
      setLoading(false)
    }
  }

  // Send selected emails
  const handleSendEmails = async () => {
    const emailsToSend = drafts.filter(draft => selectedDrafts.has(draft.id))

    if (emailsToSend.length === 0) {
      setError('Please select at least one email to send')
      return
    }

    setError(null)
    setSuccessMessage(null)
    setSending(true)

    try {
      // Update UI to show sending status
      setDrafts(prev => prev.map(draft =>
        selectedDrafts.has(draft.id)
          ? { ...draft, status: 'sending' as const }
          : draft
      ))

      const payload: SendPayload = {
        action: 'send',
        emails: emailsToSend.map(draft => ({
          to: draft.to,
          subject: draft.subject,
          body: draft.body
        }))
      }

      const result = await callAIAgent(JSON.stringify(payload), AGENT_ID)

      if (result.success && result.response.status === 'success') {
        const sentEmails = result.response.result.sent_emails || []
        const sentCount = sentEmails.length

        // Update drafts with sent status
        setDrafts(prev => prev.map(draft => {
          if (selectedDrafts.has(draft.id)) {
            const sentEmail = sentEmails.find((e: any) => e.to === draft.to)
            return {
              ...draft,
              status: sentEmail ? 'sent' as const : 'failed' as const,
              error: sentEmail ? undefined : 'Failed to send'
            }
          }
          return draft
        }))

        setSelectedDrafts(new Set())
        setSuccessMessage(`Successfully sent ${sentCount} email(s)`)
      } else {
        // Mark all as failed
        setDrafts(prev => prev.map(draft =>
          selectedDrafts.has(draft.id)
            ? { ...draft, status: 'failed' as const, error: result.response.message }
            : draft
        ))
        setError(result.response.message || 'Failed to send emails')
      }
    } catch (err) {
      // Mark all as failed
      setDrafts(prev => prev.map(draft =>
        selectedDrafts.has(draft.id)
          ? { ...draft, status: 'failed' as const, error: 'Network error' }
          : draft
      ))
      setError(err instanceof Error ? err.message : 'Failed to send emails')
    } finally {
      setSending(false)
    }
  }

  // Toggle draft selection
  const toggleDraftSelection = (draftId: string) => {
    setSelectedDrafts(prev => {
      const newSet = new Set(prev)
      if (newSet.has(draftId)) {
        newSet.delete(draftId)
      } else {
        newSet.add(draftId)
      }
      return newSet
    })
  }

  // Select all drafts
  const toggleSelectAll = () => {
    if (selectedDrafts.size === drafts.length) {
      setSelectedDrafts(new Set())
    } else {
      setSelectedDrafts(new Set(drafts.map(d => d.id)))
    }
  }

  // Edit draft
  const handleEditDraft = (draft: EmailDraft) => {
    setEditingDraft({ ...draft })
    setShowEditDialog(true)
  }

  // Save edited draft
  const handleSaveEdit = () => {
    if (!editingDraft) return

    setDrafts(prev => prev.map(draft =>
      draft.id === editingDraft.id ? editingDraft : draft
    ))
    setShowEditDialog(false)
    setEditingDraft(null)
  }

  // Delete draft
  const handleDeleteDraft = (draftId: string) => {
    setDrafts(prev => prev.filter(draft => draft.id !== draftId))
    setSelectedDrafts(prev => {
      const newSet = new Set(prev)
      newSet.delete(draftId)
      return newSet
    })
  }

  // Clear all drafts
  const handleClearDrafts = () => {
    setDrafts([])
    setSelectedDrafts(new Set())
    setSuccessMessage(null)
  }

  const recipients = parseRecipients(recipientsText)
  const recipientCount = recipients.length

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
      {/* Header */}
      <header className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg">
              <Mail className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Cold Email Outreach</h1>
              <p className="text-sm text-gray-600">AI-Powered Email Automation</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Status Messages */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-red-900">Error</p>
              <p className="text-sm text-red-700">{error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-red-600 hover:text-red-800"
            >
              <XCircle className="w-5 h-5" />
            </button>
          </div>
        )}

        {successMessage && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-green-900">Success</p>
              <p className="text-sm text-green-700">{successMessage}</p>
            </div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-green-600 hover:text-green-800"
            >
              <XCircle className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column - Campaign Setup */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Campaign Setup</CardTitle>
                <CardDescription>Configure your email outreach campaign</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Subject Line */}
                <div className="space-y-2">
                  <Label htmlFor="subject">Subject Line Template</Label>
                  <Input
                    id="subject"
                    placeholder="e.g., Quick question about {{company}}"
                    value={subjectTemplate}
                    onChange={(e) => setSubjectTemplate(e.target.value)}
                  />
                  <p className="text-xs text-gray-500">
                    Use {"{{company}}"} or other variables for personalization
                  </p>
                </div>

                {/* Email Pitch */}
                <div className="space-y-2">
                  <Label htmlFor="pitch">Email Pitch / Context</Label>
                  <Textarea
                    id="pitch"
                    rows={6}
                    placeholder="Describe your product/service and what you want to communicate..."
                    value={bodyContext}
                    onChange={(e) => setBodyContext(e.target.value)}
                  />
                </div>

                {/* Tone Selector */}
                <div className="space-y-2">
                  <Label htmlFor="tone">Tone</Label>
                  <Select value={tone} onValueChange={setTone}>
                    <SelectTrigger id="tone">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Professional">Professional</SelectItem>
                      <SelectItem value="Friendly">Friendly</SelectItem>
                      <SelectItem value="Casual">Casual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                {/* Recipients */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="recipients">Recipients</Label>
                    <Badge variant="secondary" className="flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {recipientCount} {recipientCount === 1 ? 'recipient' : 'recipients'}
                    </Badge>
                  </div>
                  <Textarea
                    id="recipients"
                    rows={4}
                    placeholder="Enter email addresses (comma or newline separated)&#10;john@acmecorp.com, sarah@startup.io&#10;mike@techco.com"
                    value={recipientsText}
                    onChange={(e) => setRecipientsText(e.target.value)}
                  />
                </div>

                {/* CSV Upload */}
                <div className="space-y-2">
                  <Label htmlFor="csv">Or Upload CSV File</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="csv"
                      type="file"
                      accept=".csv,.txt"
                      onChange={handleCSVUpload}
                      className="cursor-pointer"
                    />
                    <Upload className="w-5 h-5 text-gray-400" />
                  </div>
                </div>

                {/* Generate Button */}
                <Button
                  onClick={handleGenerateEmails}
                  disabled={loading || recipientCount === 0}
                  className="w-full bg-blue-600 hover:bg-blue-700"
                  size="lg"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Generating Emails...
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4 mr-2" />
                      Generate {recipientCount} Email{recipientCount !== 1 ? 's' : ''}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Email Preview & Actions */}
          <div>
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="text-xl">Email Previews</CardTitle>
                <CardDescription>
                  Review and edit generated email drafts
                </CardDescription>
              </CardHeader>
              <CardContent>
                {drafts.length === 0 ? (
                  <div className="text-center py-12">
                    <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500 mb-1">No email drafts yet</p>
                    <p className="text-sm text-gray-400">
                      Generate emails to see them here
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Action Bar */}
                    <div className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={selectedDrafts.size === drafts.length && drafts.length > 0}
                          onCheckedChange={toggleSelectAll}
                        />
                        <span className="text-sm text-gray-700">
                          Select All ({selectedDrafts.size} selected)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          onClick={handleSendEmails}
                          disabled={selectedDrafts.size === 0 || sending}
                          className="bg-green-600 hover:bg-green-700"
                          size="sm"
                        >
                          {sending ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Sending...
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4 mr-2" />
                              Send Selected
                            </>
                          )}
                        </Button>
                        <Button
                          onClick={handleClearDrafts}
                          variant="outline"
                          size="sm"
                        >
                          Clear
                        </Button>
                      </div>
                    </div>

                    {/* Email Drafts Table */}
                    <ScrollArea className="h-[500px] rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12"></TableHead>
                            <TableHead>Recipient</TableHead>
                            <TableHead>Subject</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="w-20">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {drafts.map((draft) => (
                            <TableRow
                              key={draft.id}
                              className="cursor-pointer hover:bg-gray-50"
                            >
                              <TableCell onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  checked={selectedDrafts.has(draft.id)}
                                  onCheckedChange={() => toggleDraftSelection(draft.id)}
                                  disabled={draft.status === 'sent'}
                                />
                              </TableCell>
                              <TableCell onClick={() => handleEditDraft(draft)}>
                                <div className="font-medium text-gray-900">
                                  {draft.to}
                                </div>
                              </TableCell>
                              <TableCell onClick={() => handleEditDraft(draft)}>
                                <div className="max-w-xs truncate text-gray-700">
                                  {draft.subject}
                                </div>
                              </TableCell>
                              <TableCell onClick={() => handleEditDraft(draft)}>
                                {draft.status === 'draft' && (
                                  <Badge variant="secondary">
                                    <FileText className="w-3 h-3 mr-1" />
                                    Draft
                                  </Badge>
                                )}
                                {draft.status === 'sending' && (
                                  <Badge className="bg-yellow-100 text-yellow-800">
                                    <Clock className="w-3 h-3 mr-1" />
                                    Sending
                                  </Badge>
                                )}
                                {draft.status === 'sent' && (
                                  <Badge className="bg-green-100 text-green-800">
                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                    Sent
                                  </Badge>
                                )}
                                {draft.status === 'failed' && (
                                  <Badge variant="destructive">
                                    <XCircle className="w-3 h-3 mr-1" />
                                    Failed
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => handleEditDraft(draft)}
                                    className="p-1 hover:bg-gray-100 rounded"
                                    disabled={draft.status === 'sent'}
                                  >
                                    <Edit2 className="w-4 h-4 text-gray-600" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteDraft(draft.id)}
                                    className="p-1 hover:bg-gray-100 rounded"
                                    disabled={draft.status === 'sending'}
                                  >
                                    <Trash2 className="w-4 h-4 text-gray-600" />
                                  </button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </ScrollArea>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Edit Email Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>Edit Email</DialogTitle>
            <DialogDescription>
              Make changes to the email before sending
            </DialogDescription>
          </DialogHeader>
          {editingDraft && (
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="edit-to">Recipient</Label>
                <Input
                  id="edit-to"
                  value={editingDraft.to}
                  onChange={(e) => setEditingDraft(prev => prev ? {...prev, to: e.target.value} : null)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-subject">Subject</Label>
                <Input
                  id="edit-subject"
                  value={editingDraft.subject}
                  onChange={(e) => setEditingDraft(prev => prev ? {...prev, subject: e.target.value} : null)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-body">Email Body</Label>
                <ScrollArea className="h-[300px] rounded-lg border">
                  <Textarea
                    id="edit-body"
                    rows={15}
                    value={editingDraft.body}
                    onChange={(e) => setEditingDraft(prev => prev ? {...prev, body: e.target.value} : null)}
                    className="min-h-[280px] border-0 focus-visible:ring-0"
                  />
                </ScrollArea>
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowEditDialog(false)
                    setEditingDraft(null)
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveEdit}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  Save Changes
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
