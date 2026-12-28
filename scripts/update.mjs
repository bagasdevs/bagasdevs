// Asks GitHub for the numbers and redraws the panels; .github/workflows/update.yml runs it daily.
import { writeFileSync } from 'node:fs'
import { calendarPanel, languagesPanel, statsPanel } from './panels.mjs'

const query = `{
  user(login: "bagasdevs") {
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { contributionCount weekday } }
      }
    }
  }
}`

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
  body: JSON.stringify({ query })
})
const { data, errors, message } = await response.json()
if (!data?.user) throw new Error(`GitHub answered ${response.status}: ${message ?? JSON.stringify(errors)}`)

const save = (file, content) => writeFileSync(new URL(`../assets/${file}.svg`, import.meta.url), content)
save('stats', statsPanel(data.user))
save('languages', languagesPanel(data.user))
save('calendar', calendarPanel(data.user))
