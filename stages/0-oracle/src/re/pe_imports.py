import sys, pefile
pe = pefile.PE(sys.argv[1])
for e in pe.DIRECTORY_ENTRY_IMPORT:
    for i in e.imports:
        print(hex(i.address), e.dll.decode(), i.name.decode() if i.name else i.ordinal)
for r in pe.DIRECTORY_ENTRY_RESOURCE.entries:
    print('res', r.name or pefile.RESOURCE_TYPE.get(r.struct.Id))
