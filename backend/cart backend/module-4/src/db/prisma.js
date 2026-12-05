const prismaModuleUrl = new URL('../../../../src/db/prisma.js', import.meta.url);
let prismaPromise;

function getPrisma() {
  prismaPromise ||= import(prismaModuleUrl).then((module) => module.prisma);
  return prismaPromise;
}

function modelProxy(model) {
  return new Proxy({}, {
    get(_target, method) {
      return async (...args) => {
        const client = await getPrisma();
        return client[model][method](...args);
      };
    }
  });
}

export const prisma = new Proxy({}, {
  get(_target, property) {
    if (property === '$transaction') {
      return async (...args) => {
        const client = await getPrisma();
        return client.$transaction(...args);
      };
    }
    return modelProxy(property);
  }
});
