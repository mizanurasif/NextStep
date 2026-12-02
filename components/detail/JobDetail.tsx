import { View, Text } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import dayjs, { type Dayjs } from 'dayjs'
import { DetailTopBar, InfoRows, KeyDateCard, Notes, Reminders, Timeline } from '@/components/detail/DetailParts'

const EMPLOYMENT_LABELS: Record<NonNullable<JobApplication['employmentType']>, string> = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  internship: 'Internship',
  contract: 'Contract',
}

const WORK_MODE_LABELS: Record<NonNullable<JobApplication['workMode']>, string> = {
  onsite: 'On-site',
  remote: 'Remote',
  hybrid: 'Hybrid',
}

const FULL_DATE = 'ddd, D MMM · h:mm A'

const JobDetail = ({ job, now }: { job: JobApplication; now: Dayjs }) => {
  const link = job.link
  const subtitle = [job.organization, job.location, job.employmentType && EMPLOYMENT_LABELS[job.employmentType]]
    .filter(Boolean)
    .join(' · ')

  return (
    <View>
      <DetailTopBar type="job" application={job} />
      <Text className="detail-title">{job.title}</Text>
      <Text className="detail-subtitle">{subtitle}</Text>

      <KeyDateCard
        application={job}
        now={now}
        action={link ? { label: 'Open circular', onPress: () => WebBrowser.openBrowserAsync(link) } : null}
      />

      <InfoRows
        rows={[
          { label: 'Deadline', value: job.deadline && dayjs(job.deadline).format(FULL_DATE) },
          {
            label: 'Interview',
            value: job.interviewAt && [dayjs(job.interviewAt).format(FULL_DATE), job.interviewMode].filter(Boolean).join(' · '),
          },
          { label: 'Location', value: job.location },
          { label: 'Salary', value: job.salary },
          { label: 'Work mode', value: job.workMode && WORK_MODE_LABELS[job.workMode] },
          { label: 'Type', value: job.employmentType && EMPLOYMENT_LABELS[job.employmentType] },
        ]}
      />

      <Timeline application={job} />
      <Reminders application={job} />
      <Notes notes={job.notes} />
    </View>
  )
}

export default JobDetail
