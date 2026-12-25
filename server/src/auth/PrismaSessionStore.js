import session from "express-session";

const sessionLifetimeMs = 10 * 60 * 1000;

function getExpiry(sessionData) {
  const expires = sessionData.cookie?.expires;
  if (expires) {
    const date = new Date(expires);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return new Date(Date.now() + sessionLifetimeMs);
}

export default class PrismaSessionStore extends session.Store {
  constructor(prisma) {
    super();
    this.prisma = prisma;
  }

  get(sid, callback) {
    this.prisma.oAuthSession.findUnique({ where: { sid } })
      .then(async (record) => {
        if (!record) return callback(null, null);
        if (record.expires <= new Date()) {
          await this.prisma.oAuthSession.deleteMany({ where: { sid } });
          return callback(null, null);
        }
        callback(null, record.data);
      })
      .catch(callback);
  }

  set(sid, sessionData, callback = () => {}) {
    const data = JSON.parse(JSON.stringify(sessionData));
    const expires = getExpiry(sessionData);
    this.prisma.oAuthSession.deleteMany({
      where: { expires: { lte: new Date() } }
    }).then(() => this.prisma.oAuthSession.upsert({
      where: { sid },
      create: { sid, data, expires },
      update: { data, expires }
    })).then(() => callback()).catch(callback);
  }

  touch(sid, sessionData, callback = () => {}) {
    this.prisma.oAuthSession.updateMany({
      where: { sid },
      data: { expires: getExpiry(sessionData) }
    }).then(() => callback()).catch(callback);
  }

  destroy(sid, callback = () => {}) {
    this.prisma.oAuthSession.deleteMany({ where: { sid } })
      .then(() => callback())
      .catch(callback);
  }
}
