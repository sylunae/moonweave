import { useI18n } from '@/app/i18n'
import { AppScreen } from '@/components/layout/AppScreen'
import { appConfig } from '@/config/app'

export default function ProfilePage() {
  const { language } = useI18n()
  return <AppScreen aria-label={appConfig.navigation.profile.label[language]} />
}
