#!/usr/bin/env python3
import sys
for fpath in [
    '/home/farraha/.hermes/cache/scratch/tradingfarracom/app/kontrol/KontrolClient.jsx',
    '/home/farraha/.hermes/cache/scratch/tradingfarracom/app/ringkasan/RingkasanClient.jsx',
    '/home/farraha/.hermes/cache/scratch/tradingfarracom/app/reporting/ReportingClient.jsx',
]:
    t = open(fpath).read()
    # Replace wrapper div start with AppShell
    t = t.replace('    <div className="min-h-screen bg-[#05080F] flex flex-col">', '    <AppShell role={role}>')
    # Replace other wrapper patterns
    t = t.replace('    <div className="min-h-screen bg-[#05080F] flex flex-col w-full max-w-7xl mx-auto">', '    <AppShell role={role}>')
    # Replace footer
    t = t.replace('<GlobalFooter />', '</AppShell>')
    # Replace last closing </div> (the main wrapper) with </AppShell>
    lines = t.split('\n')
    last_div_idx = -1
    for i in range(len(lines)-1, -1, -1):
        stripped = lines[i].strip()
        if stripped == '</div>':
            # Make sure it's not already </AppShell>
            if '</AppShell>' not in lines[i]:
                last_div_idx = i
                break
    if last_div_idx > 0:
        lines[last_div_idx] = lines[last_div_idx].replace('</div>', '</AppShell>', 1)
    open(fpath, 'w').write('\n'.join(lines))
    print(f"WRAPPED {fpath}")
