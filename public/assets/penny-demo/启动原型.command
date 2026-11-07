#!/bin/zsh
prototype_dir="${0:A:h}"
python3 "$prototype_dir/serve.py" start --open
result=$?
if (( result != 0 )); then
  read -r '?启动失败，按回车关闭窗口。'
fi
exit "$result"
