; electron-builder's uninstaller works inside the program folder, so Windows cannot delete the folder itself.
; It steps out here and removes the folder when it is empty; files that somebody else put there stay.
!macro customUnInstall
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"
!macroend
