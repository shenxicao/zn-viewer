# copies one function or constant out of the program's source, without changes
import re
def take(name,lines):
    i=next(i for i,l in enumerate(lines) if re.match(r'(async )?function '+name+r'\(|const '+name+r' =',l)); j=i
    if not re.search(r'[;}]\s*(//.*)?$',lines[i]) or lines[i].rstrip().endswith('{'):
        j=next(j for j in range(i+1,len(lines)) if re.match(r'\}(\))?;?\s*$',lines[j]) and '\n'.join(lines[i:j+1]).count('`')%2==0)
    return '\n'.join(lines[i:j+1])
