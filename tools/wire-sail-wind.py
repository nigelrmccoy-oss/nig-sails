#!/usr/bin/env python3
import sys

def main():
    repo_root = None
    # Find repo root: parent of script's parent dir that contains package.json
    import os
    script_dir = os.path.dirname(os.path.abspath(__file__))
    tools_dir = os.path.dirname(script_dir)
    for candidate in [tools_dir, os.path.dirname(tools_dir)]:
        if os.path.isfile(os.path.join(candidate, 'package.json')):
            repo_root = candidate
            break
    if not repo_root:
        print('Could not find repo root (package.json)', file=sys.stderr)
        sys.exit(1)

    hydro_path = os.path.join(repo_root, 'src', 'sim', 'hydrodynamics.ts')
    try:
        with open(hydro_path, 'r', encoding='utf-8') as f:
            content = f.read()
    except FileNotFoundError:
        print(f'Missing {hydro_path}', file=sys.stderr)
        sys.exit(1)

    # Step 2: check if already wired
    if "sailThrustFraction(" in content:
        print("already wired")
        return

    # Step 3: find anchor A (first import line) and insert new import before it
    lines = content.splitlines(True)
    import_idx = None
    for i, line in enumerate(lines):
        if line.strip().startswith('import '):
            import_idx = i
            break
    if import_idx is None:
        print('Anchor A missing', file=sys.stderr)
        sys.exit(1)

    new_import = "import { sailThrustFraction } from './sailWind.ts';\n"
    lines.insert(import_idx, new_import)

    # Step 4: find anchor B exactly twice-indented
    anchor_b_line = "  const thrustAccel = propulsion.deliveredThrustFrac * maxAccelKtPerS;"
    b_indices = [i for i, line in enumerate(lines) if line.rstrip() == anchor_b_line]
    if len(b_indices) != 1:
        print(f'Anchor B count mismatch (expected 1, got {len(b_indices)})', file=sys.stderr)
        sys.exit(1)
    b_idx = b_indices[0]

    # Replace anchor B with two lines
    new_lines = [
        "  const windSailFrac = vessel.modelId === 'sailboat' ? sailThrustFraction(env.windSpeedKt, env.windFromDeg, state.headingDeg) : 0;\n",
        "  const thrustAccel = (propulsion.deliveredThrustFrac + windSailFrac) * maxAccelKtPerS;\n"
    ]
    lines[b_idx:b_idx+1] = new_lines

    # Write back
    with open(hydro_path, 'w', encoding='utf-8') as f:
        f.write(''.join(lines))
    print("wired")

if __name__ == '__main__':
    main()
