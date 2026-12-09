export const MAX_DEMO_TURNS = 3

export type Strategy = 'diplomatic' | 'competing'

export type SimActor = {
  id: string
  name: string
  role: string
  motivation: string
}

export type Scenario = {
  id: string
  title: string
  question: string
  period: string
  context: string
  divergence: string
  actors: readonly SimActor[]
  source: { label: string; url: string }
}

export type SimulationTurn = {
  turn: number
  title: string
  summary: string
  decisions: { actorId: string; action: string }[]
}

export type SimulationReport = {
  title: string
  summary: string
  consequences: string[]
  uncertainties: string[]
}

export type SimulationResult = {
  scenarioId: string
  question: string
  strategy: Strategy
  timeline: SimulationTurn[]
  report: SimulationReport
}

type Scene = Omit<SimulationTurn, 'turn'> & { consequence: string }
type Branches = Record<Strategy, readonly [Scene, Scene, Scene]>
type DemoScenario = Scenario & {
  branches: Branches
  uncertainties: readonly string[]
}

const demoScenarios: readonly DemoScenario[] = [
  {
    id: 'ottoman-neutrality',
    title: 'The Ottoman Empire stays neutral',
    question: 'What if the Ottoman Empire had stayed neutral in World War I?',
    period: '1914 · World War I',
    context:
      'The Ottoman government initially declared neutrality while signing a secret alliance with Germany. Ottoman warships attacked Russian Black Sea ports in late October 1914, and Russia declared war on 2 November.',
    divergence: 'The cabinet blocks the Black Sea raid and insists that any naval action require its approval.',
    actors: [
      { id: 'cabinet', name: 'Ottoman cabinet', role: 'Government in Istanbul', motivation: 'Protect the straits and hold a divided government together.' },
      { id: 'russia', name: 'Russian government', role: 'Black Sea power', motivation: 'Secure commercial access and keep Ottoman warships away from Russian ports.' },
      { id: 'germany', name: 'German government', role: 'Central Powers partner', motivation: 'Preserve leverage in Istanbul and press for Ottoman alignment.' },
    ],
    source: { label: 'NZ History · Ottoman entry into the war', url: 'https://nzhistory.govt.nz/war/ottoman-empire/enters-the-war' },
    branches: {
      diplomatic: [
        {
          title: 'Istanbul limits the fleet',
          summary: 'The cabinet makes its control over the fleet public. Russia agrees to hear an Ottoman proposal for merchant shipping.',
          decisions: [
            { actorId: 'cabinet', action: 'Announces that naval movements require cabinet approval.' },
            { actorId: 'russia', action: 'Offers diplomatic talks on shipping through the straits.' },
          ],
          consequence: 'The immediate maritime crisis is defused while the Ottoman–German alliance remains unresolved.',
        },
        {
          title: 'The straits become a bargaining table',
          summary: 'Negotiators separate access for merchant vessels from passage for warships, giving both governments a position they can defend publicly.',
          decisions: [
            { actorId: 'cabinet', action: 'Proposes inspections and restrictions that apply to all belligerents.' },
            { actorId: 'germany', action: 'Seeks assurances that the arrangement will not become an Entente supply corridor.' },
          ],
          consequence: 'A shipping agreement gives Istanbul some leverage while limiting the risk of a naval incident.',
        },
        {
          title: 'Neutrality has a price',
          summary: 'The agreement holds for now. German credit grows less reliable, and Ottoman ministers look for ways to finance armed neutrality.',
          decisions: [
            { actorId: 'germany', action: 'Makes additional credit conditional on continued political alignment.' },
            { actorId: 'cabinet', action: 'Searches for alternative lenders while renewing the shipping arrangement.' },
          ],
          consequence: 'The empire avoids opening a new front in this scenario, yet its ability to remain neutral depends on financing.',
        },
      ],
      competing: [
        {
          title: 'The cabinet cancels the raid',
          summary: 'The fleet stays in port, but rival powers question how long Istanbul can keep it there.',
          decisions: [
            { actorId: 'cabinet', action: 'Withholds departure orders while preserving its alliance commitments.' },
            { actorId: 'germany', action: 'Presses ministers for a timetable for military cooperation.' },
          ],
          consequence: 'Cancelling the raid postpones a declaration of war without restoring trust.',
        },
        {
          title: 'Commercial traffic slows',
          summary: 'The cabinet introduces tighter port controls. Russia reads them as a threat to access, and shippers delay voyages.',
          decisions: [
            { actorId: 'cabinet', action: 'Tightens inspections to signal that it controls the straits.' },
            { actorId: 'russia', action: 'Demands written guarantees before resuming talks.' },
          ],
          consequence: 'Disruption to trade makes neutrality more expensive for Istanbul.',
        },
        {
          title: 'The cabinet splits over new terms',
          summary: 'As borrowing grows harder, some ministers seek new guarantees from Berlin and others keep negotiating with Russia.',
          decisions: [
            { actorId: 'germany', action: 'Offers credit on terms that deepen Ottoman dependence.' },
            { actorId: 'cabinet', action: 'Defers the credit decision to keep its coalition intact.' },
          ],
          consequence: 'Neutrality survives formally in this scenario, with little protection against a future crisis.',
        },
      ],
    },
    uncertainties: [
      'Whether either side would have recognized a neutral regime for the straits.',
      'Whether the cabinet could have financed mobilization without German credit.',
    ],
  },
  {
    id: 'waterloo',
    title: 'Napoleon wins at Waterloo',
    question: 'What if Napoleon had won the Battle of Waterloo?',
    period: '1815 · Napoleonic Wars',
    context:
      'On 18 June 1815, Napoleon fought Wellington’s army at Waterloo. Prussian troops under Blücher joined the coalition battle, which ended in Napoleon’s defeat.',
    divergence: 'Wellington withdraws before the allied armies can combine, giving Napoleon a victory on the field.',
    actors: [
      { id: 'napoleon', name: 'Napoleon Bonaparte', role: 'French emperor', motivation: 'Use a battlefield success to secure his restored government.' },
      { id: 'wellington', name: 'Duke of Wellington', role: 'Coalition commander', motivation: 'Preserve his army and keep the coalition together.' },
      { id: 'blucher', name: 'Gebhard von Blücher', role: 'Prussian commander', motivation: 'Restore coordination with Wellington and sustain the campaign.' },
    ],
    source: { label: 'National Army Museum · Battle of Waterloo', url: 'https://www.nam.ac.uk/explore/battle-waterloo' },
    branches: {
      diplomatic: [
        {
          title: 'The victory opens a diplomatic window',
          summary: 'French troops hold the field as Wellington withdraws. Napoleon asks whether coalition leaders would consider a short pause.',
          decisions: [
            { actorId: 'napoleon', action: 'Sends envoys to propose talks before the next engagement.' },
            { actorId: 'wellington', action: 'Relays the offer and keeps his army close to its coalition partners.' },
          ],
          consequence: 'The battle ends in a French victory without ending the campaign.',
        },
        {
          title: 'The allies test Napoleon’s offer',
          summary: 'The coalition considers a temporary pause for exchanges and talks, while its armies recover and coordinate.',
          decisions: [
            { actorId: 'blucher', action: 'Supports a limited pause while pressing for a unified coalition position.' },
            { actorId: 'napoleon', action: 'Offers prisoner exchanges as an opening measure.' },
          ],
          consequence: 'Talks relieve immediate pressure but produce no recognition of Napoleon’s government.',
        },
        {
          title: 'A brief truce replaces the decisive battle',
          summary: 'The commanders accept a localized truce, while allied governments continue to debate whether to recognize Napoleon.',
          decisions: [
            { actorId: 'wellington', action: 'Agrees to limited terms while reserving the coalition’s political position.' },
            { actorId: 'napoleon', action: 'Presents the truce in Paris as time to consolidate his government.' },
          ],
          consequence: 'Napoleon gains time. The question of a lasting settlement remains open.',
        },
      ],
      competing: [
        {
          title: 'Wellington withdraws intact',
          summary: 'France claims a victory, yet the coalition retains armies and the means to continue the campaign.',
          decisions: [
            { actorId: 'wellington', action: 'Keeps his army together during the withdrawal.' },
            { actorId: 'napoleon', action: 'Claims the victory publicly and presses for further French mobilization.' },
          ],
          consequence: 'The coalition loses the field without losing its ability to operate.',
        },
        {
          title: 'The coalition regroups',
          summary: 'Prussian and allied commanders put their next decisions under a common plan as new resources arrive.',
          decisions: [
            { actorId: 'blucher', action: 'Resumes coordination with Wellington after the setbacks.' },
            { actorId: 'napoleon', action: 'Asks Paris for more resources to sustain the campaign.' },
          ],
          consequence: 'France’s initial advantage shrinks as the coalition restores coordination.',
        },
        {
          title: 'One victory becomes a long campaign',
          summary: 'With both sides committed to another phase, the political value of the French victory starts to fade.',
          decisions: [
            { actorId: 'wellington', action: 'Rejects a separate deal and remains aligned with Prussia.' },
            { actorId: 'napoleon', action: 'Seeks new financing at home while coalition pressure mounts.' },
          ],
          consequence: 'The campaign stretches beyond Waterloo without a durable advantage for Napoleon.',
        },
      ],
    },
    uncertainties: [
      'How much manpower and supply each side could have mobilized after the battle.',
      'Whether the coalition’s governments would have negotiated with Napoleon after one defeat.',
    ],
  },
  {
    id: 'soviet-union',
    title: 'A new Soviet union treaty',
    question: 'What if a new union treaty had kept the Soviet Union together in 1991?',
    period: '1991 · End of the Cold War',
    context:
      'Hardliners launched a failed coup against Mikhail Gorbachev in August 1991. In December, the leaders of Russia, Ukraine, and Belarus agreed to create the Commonwealth of Independent States, and the Soviet Union dissolved.',
    divergence: 'A group of republics agrees to reopen talks on a looser union after the August coup fails.',
    actors: [
      { id: 'gorbachev', name: 'Mikhail Gorbachev', role: 'Soviet president', motivation: 'Keep a federal center while conceding substantial power to republics.' },
      { id: 'yeltsin', name: 'Boris Yeltsin', role: 'Russian president', motivation: 'Secure Russia’s authority over its economy and institutions.' },
      { id: 'republics', name: 'Republic delegations', role: 'Negotiators with different mandates', motivation: 'Preserve autonomy and avoid interruptions to trade and supplies.' },
    ],
    source: { label: 'Office of the Historian · The collapse of the Soviet Union', url: 'https://history.state.gov/milestones/1989-1992/collapse-soviet-union' },
    branches: {
      diplomatic: [
        {
          title: 'Talks reopen with a narrower agenda',
          summary: 'Delegates agree to discuss cross-border services first. Each republic reserves the right to decide its own political status.',
          decisions: [
            { actorId: 'gorbachev', action: 'Offers to give republics control over most domestic policy.' },
            { actorId: 'republics', action: 'Accept a limited meeting on trade and transport.' },
          ],
          consequence: 'An initial agreement on what to discuss keeps negotiations alive.',
        },
        {
          title: 'A provisional economic agreement',
          summary: 'Participating republics propose shared rules for clearing payments and keeping rail freight moving.',
          decisions: [
            { actorId: 'yeltsin', action: 'Accepts shared payment rules as long as Russia controls its own budget.' },
            { actorId: 'republics', action: 'Insist that membership must remain voluntary.' },
          ],
          consequence: 'A practical agreement helps supply networks keep operating while a political settlement remains unsettled.',
        },
        {
          title: 'A smaller union takes shape',
          summary: 'A group of willing republics creates a provisional council with narrowly defined powers. Other republics negotiate separately.',
          decisions: [
            { actorId: 'gorbachev', action: 'Accepts a shared council with less authority than the former federal government.' },
            { actorId: 'republics', action: 'Take the draft back to their own legislatures for approval.' },
          ],
          consequence: 'A voluntary union emerges in this scenario, with no guarantee it will outlast the provisional agreement.',
        },
      ],
      competing: [
        {
          title: 'The agenda splits over sovereignty',
          summary: 'The delegates return to the table but disagree on whether a union institution can have binding authority.',
          decisions: [
            { actorId: 'yeltsin', action: 'Demands direct Russian control of taxes and state property.' },
            { actorId: 'gorbachev', action: 'Seeks a continued role for federal institutions.' },
          ],
          consequence: 'The negotiators cannot commit to a single constitutional proposal.',
        },
        {
          title: 'Economic talks move outside the room',
          summary: 'Some republics strike separate agreements on supplies, weakening their incentive to accept a union-wide treaty.',
          decisions: [
            { actorId: 'republics', action: 'Pursue bilateral arrangements while keeping the wider talks open.' },
            { actorId: 'yeltsin', action: 'Offers direct trade terms to neighboring governments.' },
          ],
          consequence: 'Separate trade arrangements make a common political center less attractive.',
        },
        {
          title: 'The treaty survives only on paper',
          summary: 'The delegates sign an agreement to keep consulting. They leave decisions on budgets, laws, and international status to each republic.',
          decisions: [
            { actorId: 'gorbachev', action: 'Accepts a declaration of intent to keep the forum active.' },
            { actorId: 'republics', action: 'Reserve the right to withdraw from every shared arrangement.' },
          ],
          consequence: 'A regular negotiating forum survives while the political union continues to fragment.',
        },
      ],
    },
    uncertainties: [
      'Which republics’ voters or legislatures would have approved a looser union.',
      'Whether payment agreements could have withstood inflation, shortages, and fiscal disputes.',
    ],
  },
]

export const SCENARIOS: readonly Scenario[] = demoScenarios.map(
  ({ id, title, question, period, context, divergence, actors, source }) => ({
    id, title, question, period, context, divergence, actors, source,
  }),
)

export function runSimulation(
  scenarioId: string,
  turns: number,
  strategy: Strategy = 'diplomatic',
): SimulationResult {
  const scenario = demoScenarios.find(({ id }) => id === scenarioId)
  if (!scenario) throw new RangeError('Choose a valid demo scenario.')
  if (!Number.isInteger(turns) || turns < 1 || turns > MAX_DEMO_TURNS) {
    throw new RangeError(`Choose between 1 and ${MAX_DEMO_TURNS} turns.`)
  }
  if (strategy !== 'diplomatic' && strategy !== 'competing') {
    throw new RangeError('Choose a valid scenario strategy.')
  }

  const scenes = scenario.branches[strategy].slice(0, turns)
  const lastScene = scenes[scenes.length - 1]
  return {
    scenarioId,
    question: scenario.question,
    strategy,
    timeline: scenes.map(({ title, summary, decisions }, index) => ({
      turn: index + 1,
      title,
      summary,
      decisions: decisions.map((decision) => ({ ...decision })),
    })),
    report: {
      title: lastScene.title,
      summary: lastScene.consequence,
      consequences: scenes.map(({ consequence }) => consequence),
      uncertainties: [...scenario.uncertainties],
    },
  }
}
