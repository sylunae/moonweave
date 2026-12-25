import { useI18n } from '@/app/i18n'
import { navigate } from '@/app/navigation'
import { appConfig, type RouteId } from '@/config/app'
import { Button } from '@/components/ui/button'

const routes = Object.keys(appConfig.navigation) as (keyof typeof appConfig.navigation)[]

export function AppNavigation({ route }: { route: RouteId }) {
  const { language } = useI18n()
  return <nav className="app-navigation" aria-label={appConfig.navigationLabel[language]}>
    {routes.map((id) => {
      const { icon: Icon, label } = appConfig.navigation[id]
      return <Button key={id} variant="ghost" className="app-navigation-item" aria-label={label[language]} aria-current={id === route ? 'page' : undefined} onClick={() => navigate(id)}>
        <span className="app-navigation-icon"><Icon className={id === 'profile' ? 'size-6' : 'size-5'} aria-hidden /></span>
        <span className="app-navigation-label">{label[language]}</span>
      </Button>
    })}
  </nav>
}
