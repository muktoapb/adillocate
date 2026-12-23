FROM postgres:17-alpine
COPY backup.sh restore.sh /deploy/
# BusyBox cron passes the container's environment to the job, so it can reach the database.
RUN echo '0 18 * * * sh /deploy/backup.sh >/proc/1/fd/1 2>&1' > /etc/crontabs/root
ENTRYPOINT []
CMD ["crond", "-f", "-l", "8"]
