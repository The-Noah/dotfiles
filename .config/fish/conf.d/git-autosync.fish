if status is-interactive

    set -q GIT_AUTOSYNC_INTERVAL; or set -g GIT_AUTOSYNC_INTERVAL 300

    if set -q XDG_RUNTIME_DIR; and test -n "$XDG_RUNTIME_DIR"
        set -g __gas_dir "$XDG_RUNTIME_DIR/git-autosync"
    else
        set -g __gas_dir "/tmp/git-autosync-$USER"
    end
    mkdir -p "$__gas_dir"

    function __gas_stamp -a root
        echo "$__gas_dir/"(string replace -a / _ -- "$root")
    end

    function __gas_sync --on-variable PWD
        set -l root (command git rev-parse --show-toplevel 2>/dev/null); or return
        test -n "$root"; or return

        set -l stamp (__gas_stamp "$root")

        # debounce: skip if the stamp was touched within the interval
        set -l fresh (find "$stamp" -newermt "-$GIT_AUTOSYNC_INTERVAL seconds" -print -quit 2>/dev/null)
        test -n "$fresh"; and return
        touch "$stamp"

        set -l moved "$stamp.moved"
        fish -c "
            set -l before (command git -C '$root' rev-parse HEAD 2>/dev/null)
            git-autosync '$root' >/dev/null 2>&1
            set -l after (command git -C '$root' rev-parse HEAD 2>/dev/null)
            if test -n \"\$before\" -a -n \"\$after\" -a \"\$before\" != \"\$after\"
                echo \"\$before \$after\" > '$moved'
            end
        " &
        disown
    end

    function __gas_report --on-event fish_prompt
        set -l root (command git rev-parse --show-toplevel 2>/dev/null); or return
        test -n "$root"; or return

        set -l moved (__gas_stamp "$root")".moved"
        test -f "$moved"; or return

        set -l raw (cat "$moved" 2>/dev/null)
        rm -f "$moved"
        test -n "$raw"; or return

        set -l pair (string split ' ' -- "$raw")
        test (count $pair) -eq 2; or return

        set -l n (command git -C "$root" rev-list --count "$pair[1]..$pair[2]" 2>/dev/null)
        set_color yellow
        echo "↓ pulled $n commit(s) from upstream"
        set_color normal
        command git -C "$root" --no-pager diff --stat "$pair[1]..$pair[2]"
    end

    __gas_sync
end
