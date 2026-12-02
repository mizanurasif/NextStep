import { View, Text, Pressable, Linking } from 'react-native'
import { useRouter } from 'expo-router'
import dayjs, { type Dayjs } from 'dayjs'
import { useApplications } from '@/lib/applications-store'
import { findApplication } from '@/lib/applications'
import { getStatus } from '@/lib/status'
import ApplicationCard from '@/components/ApplicationCard'
import { DetailTopBar, InfoRows, KeyDateCard, Notes, Reminders, SectionTitle, Timeline } from '@/components/detail/DetailParts'

const DATE = 'D MMM YYYY'

const openEmail = (to: string, subject?: string) => {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : ''
  return Linking.openURL(`mailto:${to}${query}`)
}

// The card's button, depending on where the conversation stands. Whether a follow-up is due comes from lib/status
const getEmailAction = (professor: ProfessorApplication, now: Dayjs) => {
  const email = (label: string, subject?: string) => ({ label, onPress: () => openEmail(professor.contactEmail, subject) })
  const replySubject = professor.emailSubject ? `Re: ${professor.emailSubject}` : undefined

  if (professor.stage === 'declined') return null
  if (professor.stage === 'draft') return email('Write email', professor.emailSubject)
  if (professor.stage === 'replied') return email('Reply', replySubject)
  return email(getStatus(professor, now).followUpDue ? 'Send follow-up' : 'Open email', replySubject)
}

const ProfessorDetail = ({ professor, now }: { professor: ProfessorApplication; now: Dayjs }) => {
  const router = useRouter()
  const { applications } = useApplications()
  const linked = professor.linkedApplicationId ? findApplication(applications, professor.linkedApplicationId) : undefined

  return (
    <View>
      <DetailTopBar type="professor" application={professor} />
      <Text className="detail-title">{professor.title}</Text>
      <Text className="detail-subtitle">{professor.organization}</Text>

      <KeyDateCard application={professor} now={now} action={getEmailAction(professor, now)} />

      <InfoRows
        rows={[
          { label: 'Email', value: professor.contactEmail, onPress: () => openEmail(professor.contactEmail) },
          { label: 'Deadline', value: professor.deadline && dayjs(professor.deadline).format(`${DATE} · h:mm A`) },
          { label: 'Research area', value: professor.researchArea },
          { label: 'Email subject', value: professor.emailSubject },
          { label: 'Sent on', value: professor.sentAt && dayjs(professor.sentAt).format(DATE) },
          { label: 'Follow up on', value: professor.stage !== 'replied' && professor.followUpAt ? dayjs(professor.followUpAt).format(DATE) : null },
          { label: 'Replied on', value: professor.repliedAt && dayjs(professor.repliedAt).format(DATE) },
        ]}
      />

      {linked && (
        <>
          <SectionTitle>Linked application</SectionTitle>
          <Pressable
            onPress={() => router.push({ pathname: '/application/[id]', params: { id: linked.id } })}
            accessibilityRole="button"
          >
            <ApplicationCard application={linked} now={now} />
          </Pressable>
        </>
      )}

      <Timeline application={professor} />
      <Reminders application={professor} />
      <Notes notes={professor.notes} />
    </View>
  )
}

export default ProfessorDetail
