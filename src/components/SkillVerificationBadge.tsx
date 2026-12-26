import { Badge } from '@/components/ui/badge'
import { Award, CheckCircle, Star, Trophy } from 'lucide-react'

interface SkillVerificationBadgeProps {
  skill: string
  isVerified?: boolean
  score?: number
  isOwner?: boolean
  onVerified?: () => void
}

/**
 * A public verified badge is shown only when a trusted server-side process
 * has marked the skill as verified. Client-side quizzes are not proof of
 * identity or skill and must never write verification state.
 */
export function SkillVerificationBadge({
  skill,
  isVerified = false,
  score = 0,
}: SkillVerificationBadgeProps) {
  if (isVerified) {
    const Icon = score >= 90 ? Trophy : score >= 80 ? Star : CheckCircle
    return (
      <Badge variant={score >= 90 ? 'default' : score >= 80 ? 'secondary' : 'outline'} className="gap-1">
        <Icon className="h-3 w-3" />
        {skill}
        <span className="text-[10px] opacity-75">Verified</span>
      </Badge>
    )
  }

  return (
    <Badge variant="outline" className="gap-1 opacity-75" title="Skill verification is temporarily unavailable while the assessment is secured.">
      <Award className="h-3 w-3" />
      {skill}
    </Badge>
  )
}
